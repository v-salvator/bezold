// * GA4 Measurement Protocol: the server-side purchase hit for a paid 刊登費.
// * No runtime `@/` imports — tests/unit runs this file with plain `node --test`.
import { randomInt } from "node:crypto";
import { planAnalyticsItems } from "../../constant/payment.ts";
import type { ListingPlan } from "../../types/Payment.ts";

const MP_HOST = "https://www.google-analytics.com";

// * dev shares prod's measurement ID, so dev only ever asks GA4 to validate a
// * hit (/debug/mp/collect records nothing)
export const mpEndpoint = (dev: boolean) =>
  `${MP_HOST}/${dev ? "debug/mp" : "mp"}/collect`;

// * gtag's client_id is "<random>.<first-visit seconds>"; session_id is the
// * session start in seconds. Anything else is not from gtag.
export const isValidClientId = (value: unknown): value is string =>
  typeof value === "string" && /^\d{1,20}\.\d{1,20}$/.test(value);

export const isValidSessionId = (value: unknown): value is string =>
  typeof value === "string" && /^\d{1,20}$/.test(value);

// * the _ga cookie "GA1.1.<random>.<seconds>" holds the client_id gtag
// * actually sends. Firebase's getGoogleAnalyticsClientId can return a
// * different one on a browser's very first page, so the cookie wins.
export const clientIdFromGaCookie = (cookie: string | undefined) => {
  const match = cookie?.match(/^GA\d\.\d\.(\d{1,20}\.\d{1,20})$/);
  return match ? match[1] : undefined;
};

// * for a payment whose browser never reported its IDs: the revenue still
// * counts in GA4, just without attribution
export const generateClientId = (now = Date.now()) =>
  `${randomInt(1_000_000_000, 2_147_483_647)}.${Math.floor(now / 1000)}`;

export interface CheckoutClient {
  clientId: string;
  sessionId?: string;
  recordedAt: number; // * epoch ms
}

// * the device that paid: the paid trade number's IDs, else the latest
// * checkout attempt that reported any
export const pickCheckoutClient = (
  checkoutClients: Record<string, CheckoutClient> | undefined,
  paidMerchantTradeNo: string | undefined,
): CheckoutClient | null => {
  if (!checkoutClients) return null;
  if (paidMerchantTradeNo && checkoutClients[paidMerchantTradeNo]) {
    return checkoutClients[paidMerchantTradeNo];
  }
  const latest = Object.values(checkoutClients).sort(
    (left, right) => right.recordedAt - left.recordedAt,
  )[0];
  return latest ?? null;
};

export const buildPurchasePayload = ({
  clientId,
  sessionId,
  paymentId,
  amount,
  paymentType,
  plan,
  userId,
}: {
  clientId: string;
  sessionId?: string;
  paymentId: string;
  amount: number;
  paymentType: string;
  plan?: ListingPlan; // * absent = listing (payments before plans existed)
  // * the payer's Firebase uid, so GA4 joins this hit to the browser they
  // * signed in on. Only the uid: never email, phone or name
  userId?: string;
}) => ({
  client_id: clientId,
  ...(userId && { user_id: userId }),
  events: [
    {
      name: "purchase",
      params: {
        transaction_id: paymentId,
        value: amount,
        currency: "TWD",
        ...(paymentType && { payment_type: paymentType }),
        ...(sessionId && { session_id: sessionId }),
        // * GA4 needs a positive engagement time to count the hit in a session
        engagement_time_msec: 1,
        // * the items' prices add up to the amount the plan charged
        items: planAnalyticsItems(plan),
      },
    },
  ],
});
