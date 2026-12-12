import {
  claimPurchaseEvent,
  releasePurchaseEventClaim,
} from "@/firebase/serverUtils/payment";
import { isDevEnvironment } from "@/lib/followUp/delivery";
import {
  buildPurchasePayload,
  generateClientId,
  mpEndpoint,
  pickCheckoutClient,
} from "@/lib/analytics/measurementProtocol";

// * ECPay wants 1|OK within 10 s; this hit gets at most 3 of them
const MP_TIMEOUT_MS = 3000;

// * GA4 purchase for a paid 刊登費, once per payment, through the Measurement
// * Protocol (no browser is there when ECPay confirms a payment). Never
// * throws. Without GA4_MP_API_SECRET nothing is sent. Dev and prod share a
// * measurement ID, so dev only asks GA4 to validate the hit.
export const sendListingFeePurchaseEvent = async (paymentId: string) => {
  const apiSecret = process.env.GA4_MP_API_SECRET;
  const measurementId = process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID;
  if (!apiSecret || !measurementId) return;

  try {
    const payment = await claimPurchaseEvent(paymentId);
    if (!payment) return;

    const checkoutClient = pickCheckoutClient(
      payment.checkoutClients,
      payment.paidMerchantTradeNo,
    );
    const payload = buildPurchasePayload({
      clientId: checkoutClient?.clientId ?? generateClientId(),
      sessionId: checkoutClient?.sessionId,
      paymentId,
      amount: payment.amount,
      paymentType: payment.paymentType ?? "",
      plan: payment.plan,
      userId: payment.uid,
    });

    const dev = isDevEnvironment();
    const query = new URLSearchParams({
      measurement_id: measurementId,
      api_secret: apiSecret,
    });
    try {
      const response = await fetch(`${mpEndpoint(dev)}?${query}`, {
        method: "POST",
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(MP_TIMEOUT_MS),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      if (dev) {
        console.info(
          `[ga4] purchase ${paymentId} validated (client ${payload.client_id}${
            checkoutClient ? "" : ", generated"
          }):`,
          JSON.stringify(await response.json()),
        );
      }
    } catch (error) {
      await releasePurchaseEventClaim(paymentId);
      throw error;
    }
  } catch (error) {
    console.error(`[ga4] purchase not sent for ${paymentId}`, error);
  }
};
