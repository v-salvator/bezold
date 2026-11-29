// * 刊登費 — one payment per listing, for listings created from the start date
export const LISTING_FEE_AMOUNT = 500;

// * 2026-12-01 00:00 Taiwan time; listings created earlier never pay
export const LISTING_FEE_START = new Date("2026-12-01T00:00:00+08:00");

export const LISTING_FEE_ITEM_NAME = "Bezold 刊登費";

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
