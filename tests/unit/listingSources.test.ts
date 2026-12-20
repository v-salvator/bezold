import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type {
  ListingSourceListing,
  ListingSourcePayment,
  Payment,
  Store,
} from "@/types";
import {
  UNKNOWN_SOURCE,
  cohortListings,
  defaultListingSourceRange,
  inconsistentListings,
  listingSourcesFileName,
  paidListingRows,
  toListingSourcesCsv,
  reconcile,
  summarizeListingSources,
  taiwanDay,
  toListingSourceListing,
  toListingSourcePayment,
} from "../../utils/listingSources.ts";

// * the default range: LISTING_FEE_START (12/1, no override in tests) → 12/20
const RANGE = { from: "2026-12-01", to: "2026-12-20" };

const listing = (
  overrides: Partial<ListingSourceListing> = {},
): ListingSourceListing => ({
  id: "store-1",
  storeName: "西屯早午餐店",
  createTime: "2026-12-05T04:00:00.000Z",
  status: "pending",
  acquisitionSource: "google_ads",
  acquisitionSourceOther: "",
  ...overrides,
});

const paidListing = (
  id: string,
  paymentId: string,
  overrides: Partial<ListingSourceListing> = {},
): ListingSourceListing =>
  listing({
    id,
    listingFee: { status: "paid", paymentId, paidAt: "2026-12-06T04:00:00Z" },
    ...overrides,
  });

const payment = (
  overrides: Partial<ListingSourcePayment> = {},
): ListingSourcePayment => ({
  id: "payment-1",
  storeId: "store-1",
  amount: 500,
  paymentType: "Credit_CreditCard",
  paymentDate: "2026/12/06 12:00:00",
  tradeNo: "2612061200001",
  paidMerchantTradeNo: "BZ261206120000ABCDEF",
  duplicatePaid: [],
  simulatePaid: false,
  createTime: "2026-12-06T03:59:00.000Z",
  refunds: {},
  ...overrides,
});

const rowOf = (
  result: ReturnType<typeof summarizeListingSources>,
  key: string,
) => {
  const row = result.rows.find((candidate) => candidate.key === key);
  assert.ok(row, `no row ${key}`);
  return row;
};

describe("cohortListings", () => {
  it("keeps listings created inside the range, by Taiwan day", () => {
    const inside = [
      listing({ id: "first-minute", createTime: "2026-11-30T16:00:00.000Z" }),
      listing({ id: "last-minute", createTime: "2026-12-20T15:59:59.000Z" }),
    ];
    const outside = [
      listing({ id: "before-start", createTime: "2026-11-30T15:59:59.000Z" }),
      listing({ id: "after-end", createTime: "2026-12-20T16:00:00.000Z" }),
    ];
    assert.deepEqual(
      cohortListings([...inside, ...outside], RANGE).map((item) => item.id),
      ["first-minute", "last-minute"],
    );
  });

  it("never reaches before LISTING_FEE_START, whatever the range says", () => {
    const early = listing({ createTime: "2026-11-20T04:00:00.000Z" });
    assert.deepEqual(
      cohortListings([early], { from: "2026-11-01", to: "2026-12-20" }),
      [],
    );
  });

  it("leaves out drafts and waived listings, keeps rejected and sold", () => {
    const kept = ["pending", "approved", "rejected", "sold"].map((status) =>
      listing({ id: status, status: status as ListingSourceListing["status"] }),
    );
    const draft = listing({ id: "draft", status: "draft" });
    const waived = listing({
      id: "waived",
      listingFee: { status: "waived" },
    });
    assert.deepEqual(
      cohortListings([...kept, draft, waived], RANGE).map((item) => item.id),
      ["pending", "approved", "rejected", "sold"],
    );
  });
});

describe("summarizeListingSources", () => {
  it("has one row per source in order, then 未填, with zero rows kept", () => {
    const result = summarizeListingSources([], [], RANGE);
    assert.deepEqual(
      result.rows.map((row) => row.key),
      [
        "google_search",
        "google_ads",
        "threads",
        "facebook",
        "friend",
        "ai_tool",
        "other",
        UNKNOWN_SOURCE,
      ],
    );
    assert.equal(rowOf(result, UNKNOWN_SOURCE).label, "未填");
    assert.equal(result.total.submitted, 0);
    assert.equal(result.total.paidRate, null);
    assert.equal(result.total.averageOrder, null);
    assert.equal(result.total.share, null);
  });

  it("puts a missing or unknown source in 未填", () => {
    const result = summarizeListingSources(
      [
        listing({ id: "missing", acquisitionSource: "" }),
        listing({ id: "unknown", acquisitionSource: "tiktok" }),
      ],
      [],
      RANGE,
    );
    assert.equal(rowOf(result, UNKNOWN_SOURCE).submitted, 2);
  });

  it("counts a listing as paid only through its own settled payment", () => {
    const result = summarizeListingSources(
      [
        paidListing("store-1", "payment-1"),
        // * says paid, but its payment is missing
        paidListing("store-2", "payment-missing"),
        // * paid through a simulated payment (dev only)
        paidListing("store-3", "payment-3"),
        // * unpaid
        listing({ id: "store-4" }),
      ],
      [
        payment(),
        payment({ id: "payment-3", storeId: "store-3", simulatePaid: true }),
        // * a second payment for store-1: a duplicate, not 實收
        payment({ id: "payment-extra", duplicatePaid: ["BZX"] }),
      ],
      RANGE,
    );
    const row = rowOf(result, "google_ads");
    assert.equal(row.submitted, 4);
    assert.equal(row.paid, 1);
    assert.equal(row.revenue, 500);
  });

  it("takes the money from payment.amount and the plan from payment.plan", () => {
    const result = summarizeListingSources(
      [
        paidListing("store-1", "payment-1"),
        paidListing("store-2", "payment-2"),
      ],
      [
        // * no plan: paid before plans existed → 單刊登
        payment({ amount: 480 }),
        payment({
          id: "payment-2",
          storeId: "store-2",
          plan: "bundle",
          amount: 3500,
        }),
      ],
      RANGE,
    );
    const row = rowOf(result, "google_ads");
    assert.equal(row.listingPlanCount, 1);
    assert.equal(row.bundleCount, 1);
    assert.equal(row.revenue, 3980);
  });

  it("keeps a fully refunded listing as submitted but not paid", () => {
    const result = summarizeListingSources(
      [paidListing("store-1", "payment-1")],
      [
        payment({
          refunds: {
            BZ261206120000ABCDEF: { amount: 500, refundedOn: "2026-12-10" },
          },
        }),
      ],
      RANGE,
    );
    const row = rowOf(result, "google_ads");
    assert.equal(row.submitted, 1);
    assert.equal(row.paid, 0);
    assert.equal(row.listingPlanCount, 0);
    assert.equal(row.refunded, 500);
    assert.equal(row.revenue, 0);
  });

  it("nets a partial refund and keeps the plan", () => {
    const result = summarizeListingSources(
      [paidListing("store-1", "payment-1")],
      [
        payment({
          plan: "bundle",
          amount: 3500,
          refunds: {
            BZ261206120000ABCDEF: { amount: 3000, refundedOn: "2026-12-10" },
          },
        }),
      ],
      RANGE,
    );
    const row = rowOf(result, "google_ads");
    assert.equal(row.paid, 1);
    assert.equal(row.bundleCount, 1);
    assert.equal(row.refunded, 3000);
    assert.equal(row.revenue, 500);
  });

  it("ignores a refund recorded on a duplicate order", () => {
    const result = summarizeListingSources(
      [paidListing("store-1", "payment-1")],
      [
        payment({
          duplicatePaid: ["BZDUPLICATE"],
          refunds: { BZDUPLICATE: { amount: 500, refundedOn: "2026-12-10" } },
        }),
      ],
      RANGE,
    );
    const row = rowOf(result, "google_ads");
    assert.equal(row.refunded, 0);
    assert.equal(row.revenue, 500);
  });

  it("works out 付費率, 平均客單價 and 占比, and 合計 adds up", () => {
    const result = summarizeListingSources(
      [
        paidListing("store-1", "payment-1"),
        listing({ id: "store-2" }),
        paidListing("store-3", "payment-3", { acquisitionSource: "threads" }),
      ],
      [
        payment(),
        payment({
          id: "payment-3",
          storeId: "store-3",
          plan: "bundle",
          amount: 3500,
        }),
      ],
      RANGE,
    );
    const ads = rowOf(result, "google_ads");
    assert.equal(ads.paidRate, 0.5);
    assert.equal(ads.averageOrder, 500);
    assert.equal(ads.share, 500 / 4000);
    assert.equal(rowOf(result, "facebook").paidRate, null);
    assert.equal(rowOf(result, "facebook").share, 0);
    assert.deepEqual(
      {
        submitted: result.total.submitted,
        paid: result.total.paid,
        revenue: result.total.revenue,
        share: result.total.share,
        averageOrder: result.total.averageOrder,
      },
      { submitted: 3, paid: 2, revenue: 4000, share: 1, averageOrder: 2000 },
    );
  });

  it("only counts listings of the range", () => {
    const result = summarizeListingSources(
      [
        paidListing("store-1", "payment-1"),
        paidListing("store-2", "payment-2", {
          createTime: "2026-12-25T04:00:00.000Z",
        }),
      ],
      [payment(), payment({ id: "payment-2", storeId: "store-2" })],
      RANGE,
    );
    assert.equal(result.total.submitted, 1);
    assert.equal(result.total.revenue, 500);
  });
});

describe("toListingSourceListing", () => {
  it("keeps the report's fields and drops seller contact", () => {
    const store = {
      id: "store-1",
      storeName: "西屯早午餐店",
      createTime: new Date("2026-12-05T04:00:00.000Z"),
      updateTime: new Date("2026-12-05T04:00:00.000Z"),
      user: "seller-uid",
      userInfo: { email: "seller@example.com", phone: "0912345678" },
      acquisitionSource: "other",
      acquisitionSourceOther: "路過看到",
      listingFee: {
        status: "paid",
        paymentId: "payment-1",
        paidAt: new Date("2026-12-06T04:00:00.000Z"),
        paymentType: "Credit_CreditCard",
        plan: "bundle",
      },
    } as unknown as Store;
    assert.deepEqual(toListingSourceListing(store), {
      id: "store-1",
      storeName: "西屯早午餐店",
      createTime: "2026-12-05T04:00:00.000Z",
      status: "pending",
      acquisitionSource: "other",
      acquisitionSourceOther: "路過看到",
      listingFee: {
        status: "paid",
        paymentId: "payment-1",
        paidAt: "2026-12-06T04:00:00.000Z",
        plan: "bundle",
      },
    });
  });

  it("fills a listing from before the question with empty strings", () => {
    const store = {
      id: "store-1",
      storeName: "",
      status: "approved",
      createTime: new Date("2026-12-05T04:00:00.000Z"),
    } as unknown as Store;
    const trimmed = toListingSourceListing(store);
    assert.equal(trimmed.acquisitionSource, "");
    assert.equal(trimmed.acquisitionSourceOther, "");
    assert.equal(trimmed.status, "approved");
    assert.equal("listingFee" in trimmed, false);
  });
});

describe("toListingSourcePayment", () => {
  it("keeps refund amounts and dates, never the note or who recorded it", () => {
    const paid = {
      id: "payment-1",
      purpose: "listing_fee",
      storeId: "store-1",
      uid: "seller-uid",
      amount: 500,
      status: "paid",
      merchantTradeNos: ["BZA"],
      paidMerchantTradeNo: "BZA",
      tradeNo: "2612061200001",
      paymentType: "Credit_CreditCard",
      paymentDate: "2026/12/06 12:00:00",
      checkoutClients: { BZA: { clientId: "123.456" } },
      refunds: {
        BZA: {
          amount: 500,
          refundedOn: "2026-12-10",
          note: "退件",
          recordedBy: "admin-uid",
          recordedAt: new Date(),
        },
      },
      createTime: new Date("2026-12-06T03:59:00.000Z"),
    } as unknown as Payment & { createTime: Date };
    assert.deepEqual(toListingSourcePayment(paid), {
      id: "payment-1",
      storeId: "store-1",
      amount: 500,
      paymentType: "Credit_CreditCard",
      paymentDate: "2026/12/06 12:00:00",
      tradeNo: "2612061200001",
      paidMerchantTradeNo: "BZA",
      duplicatePaid: [],
      simulatePaid: false,
      createTime: "2026-12-06T03:59:00.000Z",
      refunds: { BZA: { amount: 500, refundedOn: "2026-12-10" } },
    });
  });
});

describe("taiwanDay", () => {
  it("formats a moment as its Taiwan calendar day", () => {
    assert.equal(taiwanDay(new Date("2026-11-30T16:00:00.000Z")), "2026-12-01");
    assert.equal(taiwanDay(new Date("2026-11-30T15:59:59.000Z")), "2026-11-30");
  });
});

describe("defaultListingSourceRange", () => {
  it("runs from LISTING_FEE_START to today, in Taiwan days", () => {
    assert.deepEqual(
      defaultListingSourceRange(new Date("2026-12-20T17:00:00.000Z")),
      { from: "2026-12-01", to: "2026-12-21" },
    );
  });
});

describe("reconcile", () => {
  it("adds 實收, refunds, duplicates awaiting refund and deleted listings", () => {
    const result = reconcile({
      listings: [
        paidListing("store-1", "payment-1"),
        // * 免付款, then paid anyway: the whole payment is a duplicate
        listing({ id: "store-2", listingFee: { status: "waived" } }),
      ],
      payments: [
        payment({
          duplicatePaid: ["BZSECOND", "BZTHIRD"],
          refunds: {
            BZ261206120000ABCDEF: { amount: 100, refundedOn: "2026-12-10" },
            BZSECOND: { amount: 500, refundedOn: "2026-12-10" },
          },
        }),
        payment({
          id: "payment-2",
          storeId: "store-2",
          paidMerchantTradeNo: "BZWAIVED",
          duplicatePaid: ["BZWAIVED"],
        }),
        payment({
          id: "payment-gone",
          storeId: "store-gone",
          plan: "bundle",
          amount: 3500,
          paidMerchantTradeNo: "BZGONE",
        }),
      ],
      deletedStoreIds: ["store-gone"],
      range: RANGE,
    });
    assert.deepEqual(result, {
      revenue: 400,
      refunded: 600,
      pendingDuplicates: { amount: 1000, count: 2 },
      deletedListings: { amount: 3500, count: 1 },
      gross: 5500,
      grossLessRefunds: 4900,
      startsAtFeeStart: true,
    });
  });

  it("treats a paid payment that settled nothing as a duplicate", () => {
    const result = reconcile({
      listings: [paidListing("store-1", "payment-1")],
      // * paid after another payment settled the listing, before
      // * duplicatePaid existed on it
      payments: [
        payment(),
        payment({ id: "payment-other", paidMerchantTradeNo: "BZOTHER" }),
      ],
      deletedStoreIds: [],
      range: RANGE,
    });
    assert.deepEqual(result.pendingDuplicates, { amount: 500, count: 1 });
    assert.equal(result.gross, 1000);
  });

  it("leaves out simulated payments and listings outside the range", () => {
    const result = reconcile({
      listings: [
        listing({ id: "store-1" }),
        listing({ id: "store-late", createTime: "2026-12-25T04:00:00Z" }),
      ],
      payments: [
        payment({ simulatePaid: true, duplicatePaid: ["BZX"] }),
        payment({ id: "payment-late", storeId: "store-late" }),
        // * a payment for a listing from before 12/1: not in listings, not
        // * deleted either
        payment({ id: "payment-old", storeId: "store-old" }),
      ],
      deletedStoreIds: [],
      range: RANGE,
    });
    assert.equal(result.gross, 0);
  });

  it("dates a deleted listing's payment by its own createTime", () => {
    const result = reconcile({
      listings: [],
      payments: [
        payment({
          storeId: "store-gone",
          createTime: "2026-12-25T04:00:00.000Z",
        }),
      ],
      deletedStoreIds: ["store-gone"],
      range: RANGE,
    });
    assert.deepEqual(result.deletedListings, { amount: 0, count: 0 });
  });

  it("knows when the range starts later than 12/1", () => {
    const result = reconcile({
      listings: [],
      payments: [],
      deletedStoreIds: [],
      range: { from: "2026-12-10", to: "2026-12-20" },
    });
    assert.equal(result.startsAtFeeStart, false);
  });
});

describe("inconsistentListings", () => {
  it("lists paid listings whose payment is missing or for another listing", () => {
    const result = inconsistentListings(
      [
        paidListing("store-1", "payment-1"),
        paidListing("store-2", "payment-missing"),
        paidListing("store-3", "payment-1"),
        paidListing("store-4", "payment-4"),
        listing({ id: "store-5" }),
      ],
      [
        payment(),
        payment({ id: "payment-4", storeId: "store-4", simulatePaid: true }),
      ],
      RANGE,
    );
    assert.deepEqual(
      result.map((item) => item.id),
      ["store-2", "store-3"],
    );
  });
});

describe("paidListingRows", () => {
  it("lists settled listings newest payment first, refunded ones included", () => {
    const rows = paidListingRows(
      [
        paidListing("store-1", "payment-1", {
          acquisitionSource: "other",
          acquisitionSourceOther: "路過看到",
        }),
        paidListing("store-2", "payment-2", { acquisitionSource: "" }),
        paidListing("store-3", "payment-3", {
          listingFee: {
            status: "paid",
            paymentId: "payment-3",
            paidAt: "2026-12-06T05:00:00Z",
          },
        }),
        listing({ id: "store-4" }),
      ],
      [
        payment(),
        payment({
          id: "payment-2",
          storeId: "store-2",
          plan: "bundle",
          amount: 3500,
          paymentDate: "2026/12/08 09:30:00",
          refunds: {
            BZ261206120000ABCDEF: { amount: 3500, refundedOn: "2026-12-11" },
          },
        }),
        // * no ECPay paymentDate: falls back to listingFee.paidAt
        payment({ id: "payment-3", storeId: "store-3", paymentDate: "" }),
      ],
      RANGE,
    );
    assert.deepEqual(
      rows.map((row) => [row.storeId, row.paidTime]),
      [
        ["store-2", "2026/12/08 09:30:00"],
        ["store-3", "2026-12-06 13:00"],
        ["store-1", "2026/12/06 12:00:00"],
      ],
    );
    const [refunded, , other] = rows;
    assert.equal(other.sourceLabel, "其他：路過看到");
    assert.equal(other.planLabel, "單刊登");
    assert.equal(other.paymentTypeLabel, "信用卡");
    assert.equal(refunded.sourceKey, UNKNOWN_SOURCE);
    assert.equal(refunded.sourceLabel, "未填");
    assert.equal(refunded.planLabel, "刊登＋加速包");
    assert.deepEqual(refunded.refund, {
      amount: 3500,
      refundedOn: "2026-12-11",
    });
    assert.equal(refunded.revenue, 0);
    assert.equal(refunded.fullyRefunded, true);
  });
});

describe("toListingSourcesCsv", () => {
  it("writes a BOM, CRLF, Chinese headers and guarded seller text", () => {
    const rows = paidListingRows(
      [
        paidListing("store-1", "payment-1", {
          storeName: "=HYPERLINK(1)",
          acquisitionSource: "other",
          acquisitionSourceOther: "朋友, 路過",
        }),
      ],
      [
        payment({
          refunds: {
            BZ261206120000ABCDEF: { amount: 100, refundedOn: "2026-12-10" },
          },
        }),
      ],
      RANGE,
    );
    const csv = toListingSourcesCsv(rows);
    assert.ok(csv.startsWith("\uFEFF"));
    const lines = csv.slice(1).split("\r\n");
    assert.equal(
      lines[0],
      "付款時間,storeId,店名,來源,方案,金額,退款金額,退款日期,實收,付款方式,綠界交易編號,MerchantTradeNo",
    );
    assert.equal(
      lines[1],
      `2026/12/06 12:00:00,store-1,'=HYPERLINK(1),"其他：朋友, 路過",單刊登,500,100,2026-12-10,400,信用卡,2612061200001,BZ261206120000ABCDEF`,
    );
    assert.equal(lines[2], "");
  });

  it("names the file by the Taiwan date", () => {
    assert.equal(
      listingSourcesFileName(new Date("2026-12-20T17:00:00.000Z")),
      "bezold-listing-sources-20261221.csv",
    );
  });
});
