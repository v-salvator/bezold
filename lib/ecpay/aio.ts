// * ECPay AIO (全方位金流) helpers: trade numbers, item text, signed checkout
// * params and notification parsing. Server-only. Relative imports only, so a
// * plain `node` script can exercise it.
import { randomInt } from "node:crypto";
import {
  generateCheckMacValue,
  verifyCheckMacValue,
  type EcpayParams,
} from "./checkMacValue.ts";
import type { EcpayConfig } from "./config.ts";
import {
  ACCELERATION_BUNDLE_ITEM_NAME,
  ACCELERATION_BUNDLE_PRICE,
  LISTING_FEE_AMOUNT,
  LISTING_FEE_ITEM_NAME,
  LISTING_PLAN,
} from "../../constant/payment.ts";
import type { ListingPlan } from "../../types/Payment.ts";

const TAIWAN_OFFSET_MS = 8 * 60 * 60 * 1000;
const TRADE_NO_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

const pad = (value: number) => String(value).padStart(2, "0");

// * "yyyy/MM/dd HH:mm:ss" in Taiwan time, whatever the server's time zone
export const taiwanDateTime = (date: Date) => {
  const taiwan = new Date(date.getTime() + TAIWAN_OFFSET_MS);
  return (
    `${taiwan.getUTCFullYear()}/${pad(taiwan.getUTCMonth() + 1)}/${pad(taiwan.getUTCDate())} ` +
    `${pad(taiwan.getUTCHours())}:${pad(taiwan.getUTCMinutes())}:${pad(taiwan.getUTCSeconds())}`
  );
};

// * BZ + yyMMddHHmmss (Taiwan) + 6 random = 20 characters, ECPay's limit.
// * Opaque on purpose: nothing ever parses an id out of it.
export const newMerchantTradeNo = (now = new Date()) => {
  const stamp = taiwanDateTime(now).replace(/\D/g, "").slice(2);
  const suffix = Array.from(
    { length: 6 },
    () => TRADE_NO_ALPHABET[randomInt(TRADE_NO_ALPHABET.length)],
  ).join("");
  return `BZ${stamp}${suffix}`;
};

// * words ECPay's WAF rejects in ItemName / TradeDesc (error 10400011);
// * list from the ECPay integration notes (developers.ecpay.com.tw/2858.md)
const WAF_KEYWORDS =
  /\b(echo|cmd|python|perl|ping|ftp|telnet|nmap|nc|chmod|kill|rm|ls|id|cd|gcc|passwd|uname|finger|mail|xterm|traceroute|tracert|tftp|wget|curl|bash|net|wsh|tclsh)(\.exe)?\b/gi;
// * tags, control characters and symbols ECPay refuses or that break the form
const UNSAFE_CHARACTERS = /[\u0000-\u001F\u007F|;&<>`'"\\$%#{}[\]^=+]/g;

// * a store name made safe for ItemName: no HTML, symbols or WAF words, at
// * most `maxLength` characters, never splitting a character
export const sanitizeItemText = (value: string, maxLength = 50) => {
  const cleaned = value
    .replace(/<[^>]*>/g, " ")
    .replace(UNSAFE_CHARACTERS, " ")
    .replace(WAF_KEYWORDS, " ")
    .replace(/\s+/g, " ")
    .trim();
  return Array.from(cleaned).slice(0, maxLength).join("").trim();
};

// * ItemName for a listing checkout. The listing plan keeps the single
// * 「Bezold 刊登費－{store}」 item; the bundle lists both items, which ECPay
// * splits on `#`. Only the store name is cleaned and capped, so the `#` and
// * the 熱門加速包 item always survive.
export const listingItemName = (
  storeName: string,
  plan: ListingPlan | undefined,
) => {
  const cleanName = sanitizeItemText(storeName);
  const listing = cleanName
    ? `${LISTING_FEE_ITEM_NAME}－${cleanName}`
    : LISTING_FEE_ITEM_NAME;
  if (plan !== LISTING_PLAN.BUNDLE) return listing;
  return (
    `${listing} ${LISTING_FEE_AMOUNT} 元 x1` +
    `#${ACCELERATION_BUNDLE_ITEM_NAME} ${ACCELERATION_BUNDLE_PRICE} 元 x1`
  );
};

export const listingTradeDesc = (plan: ListingPlan | undefined) =>
  plan === LISTING_PLAN.BUNDLE
    ? `${LISTING_FEE_ITEM_NAME}＋${ACCELERATION_BUNDLE_ITEM_NAME}`
    : LISTING_FEE_ITEM_NAME;

export interface CheckoutInput {
  merchantTradeNo: string;
  amount: number;
  itemName: string;
  tradeDesc: string;
  paymentId: string;
  storeId: string;
  now?: Date;
}

// * the signed form fields for AioCheckOut/V5 (ChoosePayment=ALL)
export const buildCheckoutParams = (
  input: CheckoutInput,
  config: EcpayConfig,
): EcpayParams => {
  const params: EcpayParams = {
    MerchantID: config.merchantId,
    MerchantTradeNo: input.merchantTradeNo,
    MerchantTradeDate: taiwanDateTime(input.now ?? new Date()),
    PaymentType: "aio",
    TotalAmount: String(input.amount),
    TradeDesc: input.tradeDesc,
    ItemName: input.itemName,
    ReturnURL: `${config.publicBaseUrl}/api/payments/ecpay/notify`,
    PaymentInfoURL: `${config.publicBaseUrl}/api/payments/ecpay/payment-info`,
    ClientBackURL: `${config.publicBaseUrl}/my-listings`,
    ChoosePayment: "ALL",
    CustomField1: input.paymentId,
    CustomField2: input.storeId,
    EncryptType: "1",
  };
  return {
    ...params,
    CheckMacValue: generateCheckMacValue(params, config.hashKey, config.hashIv),
  };
};

// * ECPay posts application/x-www-form-urlencoded; null = bad signature
export const parseSignedForm = (
  body: string,
  config: EcpayConfig,
): EcpayParams | null => {
  const params: EcpayParams = Object.fromEntries(new URLSearchParams(body));
  return verifyCheckMacValue(params, config.hashKey, config.hashIv)
    ? params
    : null;
};

// * QueryTradeInfo/V5 for one trade number. Returns the verified response
// * (TradeStatus "1" = paid, "0" = not paid yet), or null if the reply's
// * signature doesn't match. ECPay asks for card / TWQR queries 10+ minutes
// * after payment, and rate-limits fast callers with HTTP 403.
export const queryTradeInfo = async (
  merchantTradeNo: string,
  config: EcpayConfig,
): Promise<EcpayParams | null> => {
  const request: EcpayParams = {
    MerchantID: config.merchantId,
    MerchantTradeNo: merchantTradeNo,
    TimeStamp: String(Math.floor(Date.now() / 1000)),
  };
  const response = await fetch(config.queryUrl, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      ...request,
      CheckMacValue: generateCheckMacValue(
        request,
        config.hashKey,
        config.hashIv,
      ),
    }),
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error(`QueryTradeInfo HTTP ${response.status}`);
  }
  return parseSignedForm(await response.text(), config);
};
