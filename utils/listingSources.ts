// * 刊登來源 report (issue #144, SPEC.md → listing-sources → Definitions).
// * No runtime `@/` imports here — tests/unit runs this file with plain
// * `node --test`, which cannot resolve the alias. Type-only imports are fine.
import {
  ACQUISITION_SOURCES,
  ACQUISITION_SOURCE_OTHER,
  acquisitionSourceLabel,
  isAcquisitionSource,
} from "../constant/acquisitionSource.ts";
import {
  LISTING_FEE_START,
  LISTING_FEE_STATUS,
  LISTING_PLAN,
} from "../constant/payment.ts";
import { STORE_STATUS } from "../types/StoreStatus.ts";
import { paymentTypeLabel } from "./payment.ts";
import { formatTaipeiTime, toCsv } from "./storeCsv.ts";
import type {
  ListingSourceListing,
  ListingSourcePayment,
  ListingSourceRefund,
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

// * the range as times, never starting before LISTING_FEE_START
const rangeBounds = (range: ListingSourceRange) => ({
  start: Math.max(
    taiwanDayStart(range.from).getTime(),
    LISTING_FEE_START.getTime(),
  ),
  end: taiwanDayStart(range.to).getTime() + DAY_MS,
});

const isInRange = (
  isoTime: string,
  { start, end }: { start: number; end: number },
) => {
  const time = new Date(isoTime).getTime();
  return time >= start && time < end;
};

// * non-draft listings created in the range, 免付款 ones included (their
// * payments still count in the reconcile line)
const listingsInRange = (
  listings: ListingSourceListing[],
  range: ListingSourceRange,
) => {
  const bounds = rangeBounds(range);
  return listings.filter(
    (listing) =>
      isInRange(listing.createTime, bounds) &&
      listing.status !== STORE_STATUS.DRAFT,
  );
};

// * listings created in the range (never before LISTING_FEE_START), except
// * admin drafts and 免付款 listings
export const cohortListings = (
  listings: ListingSourceListing[],
  range: ListingSourceRange,
) =>
  listingsInRange(listings, range).filter(
    (listing) => listing.listingFee?.status !== LISTING_FEE_STATUS.WAIVED,
  );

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
  orderRefundOf(payment, payment.paidMerchantTradeNo);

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

export interface ListingSourceReconcile {
  revenue: number; // * 實收
  refunded: number; // * every refund recorded on an order in scope
  pendingDuplicates: { amount: number; count: number };
  deletedListings: { amount: number; count: number }; // * less refunds
  gross: number; // * what ECPay should list as 成功交易
  grossLessRefunds: number; // * the same, if ECPay subtracts 退刷
  startsAtFeeStart: boolean; // * ECPay's figure only matches from 12/1
}

// * a payment's orders that took money: its paid order and every duplicate
const ordersOf = (payment: ListingSourcePayment) =>
  Array.from(
    new Set(
      [payment.paidMerchantTradeNo, ...payment.duplicatePaid].filter(Boolean),
    ),
  );

const orderRefundOf = (payment: ListingSourcePayment, order: string) =>
  Math.min(payment.refunds[order]?.amount ?? 0, payment.amount);

// * the line that checks the page against ECPay: 實收 + refunds + duplicates
// * still to refund + payments on deleted listings = 成功交易
export const reconcile = ({
  listings,
  payments,
  deletedStoreIds,
  range,
}: {
  listings: ListingSourceListing[];
  payments: ListingSourcePayment[];
  deletedStoreIds: string[];
  range: ListingSourceRange;
}): ListingSourceReconcile => {
  const summary = summarizeListingSources(listings, payments, range);
  const paymentsById = new Map(
    payments.map((payment) => [payment.id, payment]),
  );
  const listingsById = new Map(
    listingsInRange(listings, range).map((listing) => [listing.id, listing]),
  );
  const deleted = new Set(deletedStoreIds);
  const bounds = rangeBounds(range);

  let refunded = summary.total.refunded;
  const pendingDuplicates = { amount: 0, count: 0 };
  const deletedListings = { amount: 0, count: 0 };

  for (const payment of payments) {
    if (payment.simulatePaid) continue;
    const listing = listingsById.get(payment.storeId);

    if (listing) {
      const settled =
        settledPaymentOf(listing, paymentsById)?.id === payment.id;
      for (const order of ordersOf(payment)) {
        // * the settled order is in the summary already
        if (settled && order === payment.paidMerchantTradeNo) continue;
        const orderRefund = orderRefundOf(payment, order);
        refunded += orderRefund;
        if (payment.amount > orderRefund) {
          pendingDuplicates.amount += payment.amount - orderRefund;
          pendingDuplicates.count += 1;
        }
      }
      continue;
    }

    if (deleted.has(payment.storeId) && isInRange(payment.createTime, bounds)) {
      for (const order of ordersOf(payment)) {
        const orderRefund = orderRefundOf(payment, order);
        refunded += orderRefund;
        if (payment.amount > orderRefund) {
          deletedListings.amount += payment.amount - orderRefund;
          deletedListings.count += 1;
        }
      }
    }
  }

  const gross =
    summary.total.revenue +
    refunded +
    pendingDuplicates.amount +
    deletedListings.amount;
  return {
    revenue: summary.total.revenue,
    refunded,
    pendingDuplicates,
    deletedListings,
    gross,
    grossLessRefunds: gross - refunded,
    startsAtFeeStart: rangeBounds(range).start <= LISTING_FEE_START.getTime(),
  };
};

// * cohort listings tagged paid that no paid payment backs up (missing, or
// * one for another listing). Simulated payments are expected in dev and are
// * left out without a warning.
export const inconsistentListings = (
  listings: ListingSourceListing[],
  payments: ListingSourcePayment[],
  range: ListingSourceRange,
) => {
  const paymentsById = new Map(
    payments.map((payment) => [payment.id, payment]),
  );
  return cohortListings(listings, range).filter((listing) => {
    if (listing.listingFee?.status !== LISTING_FEE_STATUS.PAID) return false;
    const payment = paymentsById.get(listing.listingFee.paymentId ?? "");
    if (payment?.simulatePaid) return false;
    return !payment || payment.storeId !== listing.id;
  });
};

export interface PaidListingRow {
  storeId: string;
  storeName: string;
  paidTime: string; // * as ECPay wrote it, else listingFee.paidAt in Taipei
  sortTime: number;
  sourceKey: string;
  sourceLabel: string; // * 「其他：…」 with the seller's text, or 未填
  planLabel: string;
  amount: number;
  refund: ListingSourceRefund | null; // * on the settled order
  revenue: number;
  fullyRefunded: boolean;
  paymentTypeLabel: string;
  tradeNo: string;
  merchantTradeNo: string;
}

const PLAN_LABEL = {
  [LISTING_PLAN.LISTING]: "單刊登",
  [LISTING_PLAN.BUNDLE]: "刊登＋加速包",
};

// * ECPay's yyyy/MM/dd HH:mm:ss, Taiwan time → epoch ms (NaN if malformed)
const ecpayTime = (paymentDate: string) =>
  new Date(
    `${paymentDate.replaceAll("/", "-").replace(" ", "T")}+08:00`,
  ).getTime();

const sourceLabelOf = (listing: ListingSourceListing) => {
  if (!isAcquisitionSource(listing.acquisitionSource)) {
    return UNKNOWN_SOURCE_LABEL;
  }
  const label = acquisitionSourceLabel(listing.acquisitionSource);
  return listing.acquisitionSource === ACQUISITION_SOURCE_OTHER &&
    listing.acquisitionSourceOther
    ? `${label}：${listing.acquisitionSourceOther}`
    : label;
};

// * the detail table: every cohort listing with a settled order (fully
// * refunded ones too), newest payment first
export const paidListingRows = (
  listings: ListingSourceListing[],
  payments: ListingSourcePayment[],
  range: ListingSourceRange,
): PaidListingRow[] => {
  const paymentsById = new Map(
    payments.map((payment) => [payment.id, payment]),
  );
  const rows: PaidListingRow[] = [];
  for (const listing of cohortListings(listings, range)) {
    const payment = settledPaymentOf(listing, paymentsById);
    if (!payment) continue;
    const refundAmount = settledRefundOf(payment);
    const recorded = payment.refunds[payment.paidMerchantTradeNo];
    const paidAt = listing.listingFee?.paidAt
      ? new Date(listing.listingFee.paidAt)
      : undefined;
    const fromEcpay = payment.paymentDate
      ? ecpayTime(payment.paymentDate)
      : NaN;
    rows.push({
      storeId: listing.id,
      storeName: listing.storeName,
      paidTime: payment.paymentDate || formatTaipeiTime(paidAt),
      sortTime: Number.isNaN(fromEcpay) ? (paidAt?.getTime() ?? 0) : fromEcpay,
      sourceKey: sourceBucketOf(listing),
      sourceLabel: sourceLabelOf(listing),
      planLabel: PLAN_LABEL[payment.plan ?? LISTING_PLAN.LISTING],
      amount: payment.amount,
      refund: recorded
        ? { amount: refundAmount, refundedOn: recorded.refundedOn }
        : null,
      revenue: payment.amount - refundAmount,
      fullyRefunded: refundAmount >= payment.amount,
      paymentTypeLabel: paymentTypeLabel(payment.paymentType),
      tradeNo: payment.tradeNo,
      merchantTradeNo: payment.paidMerchantTradeNo,
    });
  }
  return rows.sort((left, right) => right.sortTime - left.sortTime);
};

const CSV_HEADER = [
  "付款時間",
  "storeId",
  "店名",
  "來源",
  "方案",
  "金額",
  "退款金額",
  "退款日期",
  "實收",
  "付款方式",
  "綠界交易編號",
  "MerchantTradeNo",
];
// * 店名 and 來源 carry seller-typed text
const CSV_FREE_TEXT = CSV_HEADER.map(
  (column) => column === "店名" || column === "來源",
);

export const toListingSourcesCsv = (rows: PaidListingRow[]) =>
  toCsv(
    CSV_HEADER,
    rows.map((row) => [
      row.paidTime,
      row.storeId,
      row.storeName,
      row.sourceLabel,
      row.planLabel,
      row.amount,
      row.refund?.amount ?? "",
      row.refund?.refundedOn ?? "",
      row.revenue,
      row.paymentTypeLabel,
      row.tradeNo,
      row.merchantTradeNo,
    ]),
    CSV_FREE_TEXT,
  );

export const listingSourcesFileName = (now: Date) =>
  `bezold-listing-sources-${taiwanDay(now).replaceAll("-", "")}.csv`;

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
