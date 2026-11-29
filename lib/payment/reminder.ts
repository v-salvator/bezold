import {
  getOrCreateListingFeePayment,
  recordReminderError,
  recordReminderSent,
} from "@/firebase/serverUtils/payment";
import { getSiteStats, type SiteStats } from "@/firebase/serverUtils/store";
import { resolveSellerRecipients } from "@/firebase/serverUtils/followUp";
import { deliveryAddress } from "@/lib/followUp/delivery";
import { sendEmail } from "@/lib/email/brevo";
import { getEcpayConfig } from "@/lib/ecpay/config";
import { taiwanDateTime } from "@/lib/ecpay/aio";
import { listingFeeReminderEmail } from "@/lib/payment/emailTemplates";
import {
  LISTING_FEE_AMOUNT,
  LISTING_FEE_PAYMENT_METHODS,
} from "@/constant/payment";
import type { Store } from "@/types";

export type ReminderResult = "sent" | "no_email" | "send_failed";

// * one 未付款提醒信. The caller checks eligibility first (cron: day 3,
// * admin: any time). The email reuses the listing's open payment, so its
// * /pay link stays valid; each visit there makes a fresh ECPay order.
export const sendListingFeeReminder = async (
  store: Store,
  { automatic, stats }: { automatic: boolean; stats?: SiteStats | null },
): Promise<ReminderResult> => {
  const recipient = (await resolveSellerRecipients([store])).get(store.id);
  // * dev sends only to FOLLOW_UP_TEST_RECIPIENT; no address = nothing to send
  const to = deliveryAddress(recipient?.email ?? null);
  if (!to) {
    await recordReminderError(store.id, "no_email");
    return "no_email";
  }

  const paymentId = await getOrCreateListingFeePayment(store, store.user ?? "");
  const { publicBaseUrl } = getEcpayConfig();
  try {
    await sendEmail({
      to,
      tag: "listing-fee-reminder",
      content: listingFeeReminderEmail({
        appUrl: process.env.NEXT_PUBLIC_APP_URL ?? "",
        storeName: store.storeName,
        sellerName: recipient?.name ?? "",
        amountLabel: `NT$${LISTING_FEE_AMOUNT.toLocaleString()}`,
        listedDateLabel: taiwanDateTime(store.createTime).slice(0, 10),
        // * links a phone can open: the public site (ngrok URL in dev)
        payUrl: `${publicBaseUrl}/pay/${paymentId}`,
        qrImageUrl: `${publicBaseUrl}/api/payments/${paymentId}/qr.png`,
        paymentMethods: LISTING_FEE_PAYMENT_METHODS,
        stats: stats === undefined ? await getSiteStats() : stats,
      }),
    });
  } catch (error) {
    await recordReminderError(
      store.id,
      `send_failed: ${(error as Error).message}`.slice(0, 200),
    );
    return "send_failed";
  }
  // * written only after Brevo accepted it
  await recordReminderSent(store.id, automatic);
  return "sent";
};
