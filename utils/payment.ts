// * no runtime `@/` imports here — tests/unit runs this file with plain
// * `node --test`, which cannot resolve the alias. Type-only imports are fine.
import {
  ACCELERATION_BUNDLE_DAYS,
  LISTING_FEE_AMOUNT,
  LISTING_FEE_START,
  LISTING_FEE_STATUS,
  LISTING_PLAN,
  PAYMENT_STATUS,
  PAYMENT_TYPE_LABELS,
} from "../constant/payment.ts";
import { STORE_STATUS } from "../types/StoreStatus.ts";
import type { ListingPlan, PaymentStatus, Store } from "@/types";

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

type TimestampLike = { toDate: () => Date };
const hasToDate = (value: unknown): value is TimestampLike =>
  typeof (value as TimestampLike | undefined)?.toDate === "function";

// * 刊登費 and 加速包 Timestamps → Date for either Firestore SDK, only when present (an
// * undefined key would break a later updateDoc)
export const listingFeeDates = (data: {
  listingFee?: Record<string, unknown>;
  listingFeeReminder?: Record<string, unknown>;
  acceleration?: Record<string, unknown>;
  marquee?: Record<string, unknown>;
}) => {
  const convert = (fields: Record<string, unknown>) =>
    Object.fromEntries(
      Object.entries(fields).map(([key, value]) => [
        key,
        hasToDate(value) ? value.toDate() : value,
      ]),
    );
  return {
    ...(data.listingFee && { listingFee: convert(data.listingFee) }),
    ...(data.listingFeeReminder && {
      listingFeeReminder: convert(data.listingFeeReminder),
    }),
    ...(data.acceleration && { acceleration: convert(data.acceleration) }),
    ...(data.marquee && { marquee: convert(data.marquee) }),
  } as Pick<
    Store,
    "listingFee" | "listingFeeReminder" | "acceleration" | "marquee"
  >;
};

const REMINDER_STATUSES: string[] = [
  STORE_STATUS.PENDING,
  STORE_STATUS.REJECTED,
];
const DAY_MS = 24 * 60 * 60 * 1000;
export const AUTO_REMINDER_AFTER_DAYS = 3;

// * 未付款提醒信 may go to: a listing created from 12/1, pending or rejected,
// * with the fee still owed
export const isListingFeeReminderEligible = (
  store: Pick<Store, "createTime" | "listingFee" | "status">,
) => {
  const state = listingFeeState(store);
  return (
    (state === LISTING_FEE_STATE.UNPAID ||
      state === LISTING_FEE_STATE.AWAITING_PAYMENT) &&
    REMINDER_STATUSES.includes(store.status ?? STORE_STATUS.PENDING)
  );
};

// * the one automatic reminder: 3+ days after listing, never reminded before
// * (a manual send counts)
export const isDueForAutoReminder = (
  store: Pick<
    Store,
    "createTime" | "listingFee" | "status" | "listingFeeReminder"
  >,
  now: Date,
) =>
  isListingFeeReminderEligible(store) &&
  !store.listingFeeReminder &&
  now.getTime() - store.createTime.getTime() >=
    AUTO_REMINDER_AFTER_DAYS * DAY_MS;

// * 熱門加速包 bought with the listing: waiting until the listing goes live,
// * then running for ACCELERATION_BUNDLE_DAYS from the later of approval and
// * payment (a listing approved before it paid starts at payment)
export const ACCELERATION_STATE = {
  WAITING: "waiting",
  RUNNING: "running",
  ENDED: "ended",
} as const;

export type AccelerationState =
  (typeof ACCELERATION_STATE)[keyof typeof ACCELERATION_STATE];

export const accelerationWindow = (
  { approvedTime, paidAt }: { approvedTime?: Date; paidAt: Date },
  now = new Date(),
): {
  state: AccelerationState;
  daysLeft: number;
  startsAt: Date | null;
  endsAt: Date | null;
} => {
  if (!approvedTime) {
    return {
      state: ACCELERATION_STATE.WAITING,
      daysLeft: ACCELERATION_BUNDLE_DAYS,
      startsAt: null,
      endsAt: null,
    };
  }
  const startsAt = new Date(Math.max(approvedTime.getTime(), paidAt.getTime()));
  const endsAt = new Date(
    startsAt.getTime() + ACCELERATION_BUNDLE_DAYS * DAY_MS,
  );
  const remaining = endsAt.getTime() - now.getTime();
  if (remaining <= 0) {
    return { state: ACCELERATION_STATE.ENDED, daysLeft: 0, startsAt, endsAt };
  }
  return {
    state: ACCELERATION_STATE.RUNNING,
    daysLeft: Math.min(ACCELERATION_BUNDLE_DAYS, Math.ceil(remaining / DAY_MS)),
    startsAt,
    endsAt,
  };
};

// * which open checkout to reuse when a seller starts paying with `plan`.
// * An open payment for the other plan is superseded, never edited: an
// * ECPay page may still be open at its amount.
export const checkoutPlanAction = (
  openPayments: { id: string; plan?: ListingPlan }[],
  plan: ListingPlan,
): { reuseId: string | null; supersedeIds: string[] } => {
  const samePlan = openPayments.find(
    (payment) => (payment.plan ?? LISTING_PLAN.LISTING) === plan,
  );
  if (samePlan) return { reuseId: samePlan.id, supersedeIds: [] };
  return { reuseId: null, supersedeIds: openPayments.map(({ id }) => id) };
};

// * what a paid ECPay result does. A listing settled by another payment (or
// * waived) is never overwritten: the money goes on the refund list.
export const paidResultAction = ({
  paymentId,
  paymentStatus,
  paidMerchantTradeNo,
  merchantTradeNo,
  fee,
}: {
  paymentId: string;
  paymentStatus: PaymentStatus;
  paidMerchantTradeNo?: string;
  merchantTradeNo: string;
  fee?: { status: string; paymentId?: string };
}): "paid" | "already_paid" | "duplicate_paid" => {
  if (paymentStatus === PAYMENT_STATUS.PAID) {
    return paidMerchantTradeNo === merchantTradeNo
      ? "already_paid"
      : "duplicate_paid";
  }
  const settledElsewhere =
    (fee?.status === LISTING_FEE_STATUS.PAID ||
      fee?.status === LISTING_FEE_STATUS.WAIVED) &&
    fee.paymentId !== paymentId;
  return settledElsewhere ? "duplicate_paid" : "paid";
};

export const accelerationLabel = ({
  state,
  daysLeft,
}: {
  state: AccelerationState;
  daysLeft: number;
}) => {
  if (state === ACCELERATION_STATE.WAITING) return "加速包・待上架";
  if (state === ACCELERATION_STATE.ENDED) return "加速包・已結束";
  return `加速包・剩 ${daysLeft} 天`;
};

// * the /sell pay step's 等待成本 line: a day of the seller's rent against the
// * 刊登費. `monthlyRent` is the form's typed string; null when there is none.
export const rentWhileWaiting = (
  monthlyRent: string,
): { perDay: number; comparison: string } | null => {
  const rent = Number(monthlyRent);
  if (!Number.isFinite(rent) || rent <= 0) return null;
  const perDay = Math.round(rent / 30);
  const feeInDays = LISTING_FEE_AMOUNT / perDay;
  let comparison: string;
  if (feeInDays < 0.5) comparison = "不到半天的租金";
  else if (feeInDays === 0.5) comparison = "半天的租金";
  else if (feeInDays < 1) comparison = "不到一天的租金";
  else if (feeInDays === 1) comparison = "一天的租金";
  else comparison = `約 ${Math.ceil(feeInDays)} 天的租金`;
  return { perDay, comparison };
};
