// * 刊登來源 report (issue #144, SPEC.md → listing-sources → Definitions).
// * No runtime `@/` imports here — tests/unit runs this file with plain
// * `node --test`, which cannot resolve the alias. Type-only imports are fine.
import {
  ACQUISITION_SOURCES,
  isAcquisitionSource,
} from "../constant/acquisitionSource.ts";
import {
  LISTING_FEE_START,
  LISTING_FEE_STATUS,
  LISTING_PLAN,
} from "../constant/payment.ts";
import { STORE_STATUS } from "../types/StoreStatus.ts";
import type {
  ListingSourceListing,
  ListingSourcePayment,
  Payment,
  Store,
} from "@/types";

// * the 未填 bucket: no answer, or a value the question no longer offers
export const UNKNOWN_SOURCE = "unknown";
const UNKNOWN_SOURCE_LABEL = "未填";
const TOTAL_KEY = "total";

const DAY_MS = 24 * 60 * 60 * 1000;

// * a YYYY-MM-DD range of Taiwan days, both ends included
export interface ListingSourceRange {
  from: string;
  to: string;
}

export interface SourceSummaryRow {
  key: string;
  label: string;
  submitted: number;
  paid: number;
  listingPlanCount: number;
  bundleCount: number;
  refunded: number; // * on settled orders; duplicates are not in it
  revenue: number; // * 實收, net of refunds
  paidRate: number | null; // * null when nothing was submitted
  averageOrder: number | null; // * null when nothing was paid
  share: number | null; // * of total 實收; null when there is none
}

export interface ListingSourceSummary {
  rows: SourceSummaryRow[];
  total: SourceSummaryRow;
}

const taiwanDayStart = (day: string) => new Date(`${day}T00:00:00+08:00`);

const TAIWAN_DAY_FORMAT = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Taipei",
});

// * YYYY-MM-DD of the Taiwan calendar day the moment falls on
export const taiwanDay = (date: Date) => TAIWAN_DAY_FORMAT.format(date);

// * the page's default: since 刊登費 started, through today
export const defaultListingSourceRange = (
  now = new Date(),
): ListingSourceRange => ({
  from: taiwanDay(LISTING_FEE_START),
  to: taiwanDay(now),
});

const toIsoString = (value: unknown): string | undefined => {
  if (value instanceof Date) return value.toISOString();
  const withToDate = value as { toDate?: () => Date } | undefined;
  return typeof withToDate?.toDate === "function"
    ? withToDate.toDate().toISOString()
    : undefined;
};

// * listings created in the range (never before LISTING_FEE_START), except
// * admin drafts and 免付款 listings
export const cohortListings = (
  listings: ListingSourceListing[],
  range: ListingSourceRange,
) => {
  const start = Math.max(
    taiwanDayStart(range.from).getTime(),
    LISTING_FEE_START.getTime(),
  );
  const end = taiwanDayStart(range.to).getTime() + DAY_MS;
  return listings.filter((listing) => {
    const created = new Date(listing.createTime).getTime();
    return (
      created >= start &&
      created < end &&
      listing.status !== STORE_STATUS.DRAFT &&
      listing.listingFee?.status !== LISTING_FEE_STATUS.WAIVED
    );
  });
};

export const sourceBucketOf = (listing: ListingSourceListing) =>
  isAcquisitionSource(listing.acquisitionSource)
    ? listing.acquisitionSource
    : UNKNOWN_SOURCE;

// * the payment that settled the listing: its listingFee.paymentId, paid
// * (the API sends no other), for this listing, and not simulated
export const settledPaymentOf = (
  listing: ListingSourceListing,
  paymentsById: Map<string, ListingSourcePayment>,
) => {
  if (listing.listingFee?.status !== LISTING_FEE_STATUS.PAID) return undefined;
  const payment = paymentsById.get(listing.listingFee.paymentId ?? "");
  return payment && payment.storeId === listing.id && !payment.simulatePaid
    ? payment
    : undefined;
};

// * refunded on the order that settled the listing, never more than it took
export const settledRefundOf = (payment: ListingSourcePayment) =>
  Math.min(
    payment.refunds[payment.paidMerchantTradeNo]?.amount ?? 0,
    payment.amount,
  );

const emptyRow = (key: string, label: string): SourceSummaryRow => ({
  key,
  label,
  submitted: 0,
  paid: 0,
  listingPlanCount: 0,
  bundleCount: 0,
  refunded: 0,
  revenue: 0,
  paidRate: null,
  averageOrder: null,
  share: null,
});

const ratio = (part: number, whole: number) => (whole ? part / whole : null);

export const summarizeListingSources = (
  listings: ListingSourceListing[],
  payments: ListingSourcePayment[],
  range: ListingSourceRange,
): ListingSourceSummary => {
  const paymentsById = new Map(
    payments.map((payment) => [payment.id, payment]),
  );
  const rows = [
    ...ACQUISITION_SOURCES.map((source) =>
      emptyRow(source.value, source.label),
    ),
    emptyRow(UNKNOWN_SOURCE, UNKNOWN_SOURCE_LABEL),
  ];
  const rowsByKey = new Map(rows.map((row) => [row.key, row]));
  const total = emptyRow(TOTAL_KEY, "合計");

  for (const listing of cohortListings(listings, range)) {
    const row = rowsByKey.get(sourceBucketOf(listing))!;
    for (const target of [row, total]) target.submitted += 1;

    const payment = settledPaymentOf(listing, paymentsById);
    if (!payment) continue;
    const refunded = settledRefundOf(payment);
    for (const target of [row, total]) target.refunded += refunded;
    // * a fully refunded listing was submitted, but nothing was kept
    if (refunded >= payment.amount) continue;

    const isBundle = payment.plan === LISTING_PLAN.BUNDLE;
    for (const target of [row, total]) {
      target.paid += 1;
      if (isBundle) target.bundleCount += 1;
      else target.listingPlanCount += 1;
      target.revenue += payment.amount - refunded;
    }
  }

  for (const row of [...rows, total]) {
    row.paidRate = ratio(row.paid, row.submitted);
    row.averageOrder = ratio(row.revenue, row.paid);
    row.share = ratio(row.revenue, total.revenue);
  }
  return { rows, total };
};

// * the API's listing row: never userInfo, the seller uid or contact fields
export const toListingSourceListing = (store: Store): ListingSourceListing => {
  const fee = store.listingFee;
  const paidAt = toIsoString(fee?.paidAt);
  return {
    id: store.id,
    storeName: store.storeName ?? "",
    createTime: toIsoString(store.createTime) ?? "",
    status: store.status ?? STORE_STATUS.PENDING,
    acquisitionSource: store.acquisitionSource ?? "",
    acquisitionSourceOther: store.acquisitionSourceOther ?? "",
    ...(fee && {
      listingFee: {
        status: fee.status,
        ...(fee.paymentId && { paymentId: fee.paymentId }),
        ...(paidAt && { paidAt }),
        ...(fee.plan && { plan: fee.plan }),
      },
    }),
  };
};

// * the API's payment row: refund amounts and days only, never the note or
// * who recorded it; never the seller uid or GA clients
export const toListingSourcePayment = (
  payment: Payment & { createTime: unknown },
): ListingSourcePayment => ({
  id: payment.id,
  storeId: payment.storeId,
  ...(payment.plan && { plan: payment.plan }),
  amount: payment.amount,
  paymentType: payment.paymentType ?? "",
  paymentDate: payment.paymentDate ?? "",
  tradeNo: payment.tradeNo ?? "",
  paidMerchantTradeNo: payment.paidMerchantTradeNo ?? "",
  duplicatePaid: payment.duplicatePaid ?? [],
  simulatePaid: payment.simulatePaid === true,
  createTime: toIsoString(payment.createTime) ?? "",
  refunds: Object.fromEntries(
    Object.entries(payment.refunds ?? {}).map(([merchantTradeNo, refund]) => [
      merchantTradeNo,
      { amount: refund.amount, refundedOn: refund.refundedOn },
    ]),
  ),
});
