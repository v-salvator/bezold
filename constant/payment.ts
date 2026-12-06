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
