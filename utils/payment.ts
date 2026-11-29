import {
  LISTING_FEE_START,
  LISTING_FEE_STATUS,
  PAYMENT_TYPE_LABELS,
} from "@/constant/payment";
import { STORE_STATUS, type Store } from "@/types";

// * what a listing's 刊登費 looks like to sellers and admins
export const LISTING_FEE_STATE = {
  EXEMPT: "exempt", // * created before LISTING_FEE_START, never backfilled
  UNPAID: "unpaid",
  AWAITING_PAYMENT: "awaiting_payment",
  PAID: "paid",
  WAIVED: "waived",
} as const;

export type ListingFeeState =
  (typeof LISTING_FEE_STATE)[keyof typeof LISTING_FEE_STATE];

export const isBeforeListingFeeStart = (store: Pick<Store, "createTime">) =>
  store.createTime.getTime() < LISTING_FEE_START.getTime();

export const listingFeeState = (
  store: Pick<Store, "createTime" | "listingFee">,
): ListingFeeState => {
  switch (store.listingFee?.status) {
    case LISTING_FEE_STATUS.PAID:
      return LISTING_FEE_STATE.PAID;
    case LISTING_FEE_STATUS.WAIVED:
      return LISTING_FEE_STATE.WAIVED;
    case LISTING_FEE_STATUS.AWAITING_PAYMENT:
      return LISTING_FEE_STATE.AWAITING_PAYMENT;
    default:
      return isBeforeListingFeeStart(store)
        ? LISTING_FEE_STATE.EXEMPT
        : LISTING_FEE_STATE.UNPAID;
  }
};

// * paid, waived or exempt — an admin may approve it
export const isListingFeeSettled = (
  store: Pick<Store, "createTime" | "listingFee">,
) => {
  const state = listingFeeState(store);
  return (
    state === LISTING_FEE_STATE.PAID ||
    state === LISTING_FEE_STATE.WAIVED ||
    state === LISTING_FEE_STATE.EXEMPT
  );
};

const PAYABLE_STATUSES: string[] = [
  STORE_STATUS.PENDING,
  STORE_STATUS.APPROVED,
  STORE_STATUS.REJECTED,
];

// * why a seller can't start a payment for this listing, or null if they can
export const listingFeeBlocker = (
  store: Pick<Store, "createTime" | "listingFee" | "status">,
): "exempt" | "settled" | "status" | null => {
  const state = listingFeeState(store);
  if (state === LISTING_FEE_STATE.EXEMPT) return "exempt";
  if (state === LISTING_FEE_STATE.PAID || state === LISTING_FEE_STATE.WAIVED)
    return "settled";
  // * docs written before status existed count as pending, like ListingCard
  if (!PAYABLE_STATUSES.includes(store.status ?? STORE_STATUS.PENDING))
    return "status";
  return null;
};

// * ECPay PaymentType (Credit_CreditCard, ATM_LAND, …) → 信用卡, 綠界 ATM, …
export const paymentTypeLabel = (paymentType: string | undefined) => {
  if (!paymentType) return "";
  const match = PAYMENT_TYPE_LABELS.find(([prefix]) =>
    paymentType.startsWith(prefix),
  );
  return match ? match[1] : paymentType;
};
