import {
  claimPaidEmail,
  getPaymentById,
  releasePaidEmailClaim,
} from "@/firebase/serverUtils/payment";
import { getRawStoreById, getSiteStats } from "@/firebase/serverUtils/store";
import { resolveSellerRecipients } from "@/firebase/serverUtils/followUp";
import { deliveryAddress } from "@/lib/followUp/delivery";
import { sendEmail } from "@/lib/email/brevo";
import { taiwanDateTime } from "@/lib/ecpay/aio";
import { listingFeePaidEmail } from "@/lib/payment/emailTemplates";
import { paymentTypeLabel } from "@/utils/payment";
import { LISTING_PLAN } from "@/constant/payment";

// * 付款成功信, once per paid payment. Never throws: the ECPay callback must
// * answer 1|OK whatever happens to the email.
export const sendListingFeePaidEmail = async (paymentId: string) => {
  try {
    if (!(await claimPaidEmail(paymentId))) return;
    const payment = await getPaymentById(paymentId);
    const store = payment ? await getRawStoreById(payment.storeId) : null;
    if (!payment || !store) return;

    const recipient = (await resolveSellerRecipients([store])).get(store.id);
    // * dev sends only to FOLLOW_UP_TEST_RECIPIENT (mock stores point at real
    // * people); no address = nothing to send
    const to = deliveryAddress(recipient?.email ?? null);
    if (!to) {
      console.warn(`[listing-fee] paid email: no recipient for ${store.id}`);
      await releasePaidEmailClaim(paymentId);
      return;
    }

    try {
      await sendEmail({
        to,
        tag: "listing-fee-paid",
        content: listingFeePaidEmail({
          appUrl: process.env.NEXT_PUBLIC_APP_URL ?? "",
          storeName: store.storeName,
          sellerName: recipient?.name ?? "",
          amountLabel: `NT$${payment.amount.toLocaleString()}`,
          // * ECPay's PaymentDate is already Taiwan time
          paidDateLabel: (
            payment.paymentDate ?? taiwanDateTime(new Date())
          ).slice(0, 10),
          paymentMethodLabel: paymentTypeLabel(payment.paymentType) || "綠界",
          stats: await getSiteStats(),
          bundle: payment.plan === LISTING_PLAN.BUNDLE,
        }),
      });
    } catch (error) {
      await releasePaidEmailClaim(paymentId);
      throw error;
    }
  } catch (error) {
    console.error(`[listing-fee] paid email failed for ${paymentId}`, error);
  }
};
