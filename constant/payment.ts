import { ACCELERATION_PLANS } from "./acceleration.ts";
import type { RefundError } from "@/types";

// * 刊登費 — one payment per listing, for listings created from the start date
export const LISTING_FEE_AMOUNT = 500;

const LISTING_FEE_LAUNCH_DAY = "2026-12-01";

// * a YYYY-MM-DD day at 00:00 Taiwan time; Invalid Date for a day that
// * doesn't exist (e.g. 2026-02-31)
const taiwanMidnight = (day: string) => {
  const date = new Date(`${day}T00:00:00+08:00`);
  const taiwanDay = Number.isNaN(date.getTime())
    ? ""
    : new Date(date.getTime() + 8 * 3600 * 1000).toISOString().slice(0, 10);
  return taiwanDay === day ? date : new Date(NaN);
};

// * dev only: NEXT_PUBLIC_LISTING_FEE_START_OVERRIDE=YYYY-MM-DD moves the
// * start so the fee UI can be tested before launch. Anything but
// * NEXT_PUBLIC_ENV_VERSION=dev ignores it.
export const resolveListingFeeStart = (
  envVersion: string | undefined,
  override: string | undefined,
) => {
  if (
    envVersion === "dev" &&
    override &&
    /^\d{4}-\d{2}-\d{2}$/.test(override)
  ) {
    const start = taiwanMidnight(override);
    if (!Number.isNaN(start.getTime())) return start;
  }
  return taiwanMidnight(LISTING_FEE_LAUNCH_DAY);
};

// * 2026-12-01 00:00 Taiwan time; listings created earlier never pay.
// * Both variables are spelled out so Next inlines them in client bundles.
export const LISTING_FEE_START = resolveListingFeeStart(
  process.env.NEXT_PUBLIC_ENV_VERSION,
  process.env.NEXT_PUBLIC_LISTING_FEE_START_OVERRIDE,
);

export const LISTING_FEE_ITEM_NAME = "Bezold 刊登費";

// * the GA4 ecommerce item for begin_checkout (browser) and purchase (server)
export const LISTING_FEE_ANALYTICS_ITEM = {
  item_id: "listing_fee",
  item_name: "刊登費",
  price: LISTING_FEE_AMOUNT,
  quantity: 1,
};

// * what a checkout pays for: the listing alone, or the listing plus
// * 熱門加速包 at a discount. Absent on payments made before plans existed.
export const LISTING_PLAN = {
  LISTING: "listing",
  BUNDLE: "bundle",
} as const;

type Plan = (typeof LISTING_PLAN)[keyof typeof LISTING_PLAN];

export const isListingPlan = (value: unknown): value is Plan =>
  value === LISTING_PLAN.LISTING || value === LISTING_PLAN.BUNDLE;

const hotPlan = ACCELERATION_PLANS.find((plan) => plan.id === "hot");
if (!hotPlan) throw new Error("ACCELERATION_PLANS has no hot plan");

// * 熱門加速包 at its list price (3,200), and 現折 200 when bought with the listing
export const ACCELERATION_BUNDLE_ITEM_NAME = hotPlan.name;
export const ACCELERATION_LIST_PRICE = Number(hotPlan.price.replace(/,/g, ""));
export const ACCELERATION_BUNDLE_DISCOUNT = 200;
export const ACCELERATION_BUNDLE_PRICE =
  ACCELERATION_LIST_PRICE - ACCELERATION_BUNDLE_DISCOUNT;
// * counted from the later of approval and payment
export const ACCELERATION_BUNDLE_DAYS = 30;

export const planAmount = (plan: Plan | undefined) =>
  plan === LISTING_PLAN.BUNDLE
    ? LISTING_FEE_AMOUNT + ACCELERATION_BUNDLE_PRICE
    : LISTING_FEE_AMOUNT;

const ACCELERATION_ANALYTICS_ITEM = {
  item_id: "acceleration_hot",
  item_name: ACCELERATION_BUNDLE_ITEM_NAME,
  price: ACCELERATION_BUNDLE_PRICE,
  quantity: 1,
};

// * GA4 items for a plan; their prices add up to planAmount(plan)
export const planAnalyticsItems = (plan: Plan | undefined) =>
  plan === LISTING_PLAN.BUNDLE
    ? [LISTING_FEE_ANALYTICS_ITEM, ACCELERATION_ANALYTICS_ITEM]
    : [LISTING_FEE_ANALYTICS_ITEM];

export const LISTING_FEE_STATUS = {
  AWAITING_PAYMENT: "awaiting_payment",
  PAID: "paid",
  WAIVED: "waived",
} as const;

export const PAYMENT_STATUS = {
  PENDING: "pending",
  AWAITING_PAYMENT: "awaiting_payment",
  PAID: "paid",
  FAILED: "failed",
  // * the seller switched plans before paying; still honoured if paid later
  SUPERSEDED: "superseded",
} as const;

export const PAYMENT_PURPOSE = {
  LISTING_FEE: "listing_fee",
} as const;

// * what ECPay's page offers with ChoosePayment=ALL on our account; add TWQR
// * here once it is activated in the ECPay backend
export const LISTING_FEE_PAYMENT_METHODS = [
  "信用卡（一次付清）",
  "ATM 櫃員機（繳費有效期限 3 天）",
  "網路 ATM",
  "超商代碼",
  "超商條碼",
  "Apple Pay",
];

// * ECPay PaymentType prefixes → the name sellers see
export const PAYMENT_TYPE_LABELS: [prefix: string, label: string][] = [
  ["Credit", "信用卡"],
  ["Flexible", "信用卡"],
  ["ApplePay", "Apple Pay"],
  ["WebATM", "網路 ATM"],
  ["ATM", "綠界 ATM"],
  ["CVS", "超商代碼"],
  ["BARCODE", "超商條碼"],
  ["TWQR", "TWQR 行動支付"],
  ["WeiXin", "微信支付"],
];

// * 退款紀錄 (record-only, #144)
export const REFUND_NOTE_MAX_LENGTH = 200;

export const REFUND_ERROR_MESSAGES: Record<RefundError, string> = {
  not_paid: "這筆付款不是已付款狀態，不能記錄退款",
  unknown_order: "找不到這筆綠界訂單",
  invalid_amount: "退款金額需為 1 到訂單金額之間的整數",
  invalid_date: "退款日期需介於付款日與今天之間",
  note_too_long: `備註最多 ${REFUND_NOTE_MAX_LENGTH} 字`,
};
