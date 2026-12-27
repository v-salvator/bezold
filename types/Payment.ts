import type { Timestamp } from "firebase/firestore";
import type {
  LISTING_FEE_STATUS,
  LISTING_PLAN,
  PAYMENT_PURPOSE,
  PAYMENT_STATUS,
} from "@/constant/payment";
import type { AccelerationPlanId } from "@/constant/acceleration";
import type { CheckoutClient } from "@/lib/analytics/measurementProtocol";

export type ListingFeeStatus =
  (typeof LISTING_FEE_STATUS)[keyof typeof LISTING_FEE_STATUS];
export type PaymentStatus =
  (typeof PAYMENT_STATUS)[keyof typeof PAYMENT_STATUS];
export type ListingPlan = (typeof LISTING_PLAN)[keyof typeof LISTING_PLAN];
export type PaymentPurpose =
  (typeof PAYMENT_PURPOSE)[keyof typeof PAYMENT_PURPOSE];

// * ATM / 超商: what the seller still has to pay, from ECPay's PaymentInfoURL
export interface ListingFeePaymentInfo {
  paymentType: string; // * e.g. ATM_LAND, CVS_CVS
  bankCode?: string;
  account?: string; // * ATM virtual account
  paymentNo?: string; // * 超商代碼 / 條碼
  expireDate: string; // * yyyy/MM/dd HH:mm:ss, Taiwan time
}

// * on the store, written only by the Admin SDK or an admin. Absent = unpaid
// * (or exempt, for listings created before LISTING_FEE_START).
export interface ListingFee<TimeType = Date> {
  status: ListingFeeStatus;
  paymentId?: string;
  paidAt?: TimeType;
  paymentType?: string; // * ECPay PaymentType of the paid order
  plan?: ListingPlan; // * absent = listing (paid before plans existed)
  paymentInfo?: ListingFeePaymentInfo;
  waivedBy?: string; // * admin uid
}

// * on the store when 熱門加速包 was bought with the listing, written only by
// * the Admin SDK. The 30 days are derived (accelerationWindow), not stored.
export interface StoreAcceleration<TimeType = Date> {
  plan: "hot";
  source: "bundle";
  paymentId: string;
  paidAt: TimeType;
}

// * 跑馬燈 for a 加速包 ordered through the Google Form, switched on by an
// * admin. The end is derived from the plan's marqueeDays, not stored.
export interface StoreMarquee<TimeType = Date> {
  plan: AccelerationPlanId;
  startedAt: TimeType;
}

export interface ListingFeeReminder<TimeType = Date> {
  autoSentAt?: TimeType; // * the day-3 cron sent it
  lastSentAt?: TimeType;
  sentCount: number;
  lastError?: string; // * e.g. no_email
}

// * a refund done by hand (ECPay 退刷, or a bank transfer for ATM / 超商),
// * recorded by an admin. One per ECPay order; recording again replaces it.
export interface PaymentRefund<TimeType = Timestamp> {
  amount: number; // * NT$, 1 … payment.amount
  refundedOn: string; // * YYYY-MM-DD, Taiwan day the money went back
  note: string; // * "" when none, ≤ 200 characters
  recordedBy: string; // * admin uid
  recordedAt: TimeType;
}

// * why validateRefund refused a refund; the API answers 400 with it
export type RefundError =
  | "not_paid"
  | "unknown_order"
  | "invalid_amount"
  | "invalid_date"
  | "note_too_long";

// * payments/{paymentId} — Admin SDK only. One doc per listing checkout; each
// * visit to /pay/{paymentId} adds a MerchantTradeNo (ECPay refuses reuse).
export interface PaymentDoc {
  purpose: PaymentPurpose;
  plan?: ListingPlan; // * absent = listing; picks the amount once, never changed
  storeId: string;
  uid: string;
  amount: number;
  status: PaymentStatus;
  merchantTradeNos: string[];
  paidMerchantTradeNo?: string;
  tradeNo?: string; // * ECPay's own trade number
  paymentType?: string;
  paymentDate?: string; // * yyyy/MM/dd HH:mm:ss, Taiwan time
  simulatePaid?: boolean;
  rtnCode?: string;
  rtnMsg?: string;
  lastError?: string; // * mismatch | simulated_payment
  // * a second paid order for an already-paid payment: refund it by hand
  duplicatePaid?: string[];
  paidEmailSentAt?: Timestamp;
  // * GA client of the browser that opened /pay, per MerchantTradeNo, so the
  // * server-side GA4 purchase is credited to the seller's visit
  checkoutClients?: Record<string, CheckoutClient>;
  purchaseEventSentAt?: Timestamp;
  // * keyed by MerchantTradeNo: the paid order or one in duplicatePaid
  refunds?: Record<string, PaymentRefund>;
  createTime: Timestamp;
  updateTime: Timestamp;
}

export interface Payment extends Omit<
  PaymentDoc,
  "createTime" | "updateTime" | "paidEmailSentAt" | "purchaseEventSentAt"
> {
  id: string;
}
