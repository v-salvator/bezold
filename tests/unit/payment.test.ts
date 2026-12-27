import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  ecpayUrlEncode,
  generateCheckMacValue,
  verifyCheckMacValue,
} from "../../lib/ecpay/checkMacValue.ts";
import {
  buildCheckoutParams,
  newMerchantTradeNo,
  parseSignedForm,
  listingItemName,
  listingTradeDesc,
  sanitizeItemText,
  taiwanDateTime,
} from "../../lib/ecpay/aio.ts";
import type { EcpayConfig } from "../../lib/ecpay/config.ts";
import {
  ACCELERATION_STATE,
  LISTING_FEE_STATE,
  accelerationLabel,
  accelerationWindow,
  checkoutPlanAction,
  isDueForAutoReminder,
  paidResultAction,
  isListingFeeReminderEligible,
  isListingFeeSettled,
  listingFeeBlocker,
  listingFeeDates,
  listingFeeState,
  rentWhileWaiting,
  paymentTypeLabel,
} from "../../utils/payment.ts";
import {
  ACCELERATION_BUNDLE_DAYS,
  ACCELERATION_BUNDLE_DISCOUNT,
  ACCELERATION_BUNDLE_PRICE,
  ACCELERATION_LIST_PRICE,
  LISTING_PLAN,
  isListingPlan,
  planAmount,
  planAnalyticsItems,
  resolveListingFeeStart,
} from "../../constant/payment.ts";

// * ECPay's public stage keys (published in their docs), never prod ones
const CONFIG: EcpayConfig = {
  merchantId: "3002607",
  hashKey: "pwFHCqoQZGmho4w6",
  hashIv: "EkRm7iFT261dpevs",
  checkoutUrl: "https://payment-stage.ecpay.com.tw/Cashier/AioCheckOut/V5",
  queryUrl: "https://payment-stage.ecpay.com.tw/Cashier/QueryTradeInfo/V5",
  publicBaseUrl: "https://bezold.example",
};

const BEFORE_START = new Date("2026-11-30T15:59:59Z"); // * 23:59:59 Taiwan
const AFTER_START = new Date("2026-11-30T16:00:00Z"); // * 12/1 00:00 Taiwan

describe("ecpayUrlEncode", () => {
  it("matches PHP urlencode + lowercase + .NET restore", () => {
    assert.equal(ecpayUrlEncode("a b"), "a+b");
    assert.equal(ecpayUrlEncode("~'"), "%7e%27");
    assert.equal(ecpayUrlEncode("!*()-_."), "!*()-_.");
    assert.equal(ecpayUrlEncode("A=B&中"), "a%3db%26%e4%b8%ad");
  });
});

describe("CheckMacValue", () => {
  const params = {
    MerchantID: "3002607",
    TotalAmount: "500",
    ItemName: "測試",
  };

  it("is 64 uppercase hex characters and ignores key order and case", () => {
    const value = generateCheckMacValue(params, CONFIG.hashKey, CONFIG.hashIv);
    assert.match(value, /^[0-9A-F]{64}$/);
    const reordered = {
      TotalAmount: "500",
      ItemName: "測試",
      MerchantID: "3002607",
    };
    assert.equal(
      generateCheckMacValue(reordered, CONFIG.hashKey, CONFIG.hashIv),
      value,
    );
  });

  it("verifies its own value, in either case, and rejects tampering", () => {
    const value = generateCheckMacValue(params, CONFIG.hashKey, CONFIG.hashIv);
    const signed = { ...params, CheckMacValue: value };
    assert.ok(verifyCheckMacValue(signed, CONFIG.hashKey, CONFIG.hashIv));
    assert.ok(
      verifyCheckMacValue(
        { ...signed, CheckMacValue: value.toLowerCase() },
        CONFIG.hashKey,
        CONFIG.hashIv,
      ),
    );
    assert.ok(
      !verifyCheckMacValue(
        { ...signed, TotalAmount: "1" },
        CONFIG.hashKey,
        CONFIG.hashIv,
      ),
    );
    assert.ok(!verifyCheckMacValue(params, CONFIG.hashKey, CONFIG.hashIv));
  });
});

describe("trade numbers and dates", () => {
  it("formats Taiwan time whatever the server zone", () => {
    assert.equal(taiwanDateTime(AFTER_START), "2026/12/01 00:00:00");
  });

  it("makes 20-character BZ trade numbers stamped in Taiwan time", () => {
    const tradeNo = newMerchantTradeNo(new Date("2026-12-01T03:04:05Z"));
    assert.match(tradeNo, /^BZ261201110405[A-Z0-9]{6}$/);
    assert.notEqual(newMerchantTradeNo(), newMerchantTradeNo());
  });
});

describe("sanitizeItemText", () => {
  const cases: [string, string][] = [
    ["  範例咖啡廳  ", "範例咖啡廳"],
    ["咖啡|echo<b>店", "咖啡 店"],
    ["<script>alert(1)</script>", "alert(1)"],
    ["echo; curl", ""],
    ["100% 好店 #1 & Co.", "100 好店 1 Co."],
    ["internet café ls -la", "internet café -la"],
  ];
  for (const [input, expected] of cases) {
    it(`cleans ${JSON.stringify(input)}`, () => {
      assert.equal(sanitizeItemText(input), expected);
    });
  }

  it("cuts to 50 characters without splitting one", () => {
    const cleaned = sanitizeItemText("一二三四五六七八九十".repeat(6));
    assert.equal(Array.from(cleaned).length, 50);
  });
});

describe("buildCheckoutParams", () => {
  const fields = buildCheckoutParams(
    {
      merchantTradeNo: "BZ261201000000ABCDEF",
      amount: 500,
      itemName: "Bezold 刊登費－範例",
      tradeDesc: "Bezold 刊登費",
      paymentId: "pay1",
      storeId: "store1",
      now: AFTER_START,
    },
    CONFIG,
  );

  it("sends ChoosePayment=ALL with our ids and callback URLs", () => {
    assert.equal(fields.ChoosePayment, "ALL");
    assert.equal(fields.TotalAmount, "500");
    assert.equal(fields.MerchantTradeDate, "2026/12/01 00:00:00");
    assert.equal(fields.CustomField1, "pay1");
    assert.equal(fields.CustomField2, "store1");
    assert.equal(
      fields.ReturnURL,
      "https://bezold.example/api/payments/ecpay/notify",
    );
    assert.equal(
      fields.PaymentInfoURL,
      "https://bezold.example/api/payments/ecpay/payment-info",
    );
    assert.equal(fields.ClientBackURL, "https://bezold.example/my-listings");
    assert.equal("OrderResultURL" in fields, false);
  });

  it("round-trips through a signed form post", () => {
    const body = new URLSearchParams(fields).toString();
    assert.deepEqual(parseSignedForm(body, CONFIG), fields);
    assert.equal(
      parseSignedForm(body.replace("TotalAmount=500", "TotalAmount=5"), CONFIG),
      null,
    );
  });
});

describe("resolveListingFeeStart", () => {
  const launch = new Date("2026-12-01T00:00:00+08:00").getTime();

  it("is 2026-12-01 00:00 Taiwan time by default", () => {
    assert.equal(
      resolveListingFeeStart(undefined, undefined).getTime(),
      launch,
    );
    assert.equal(resolveListingFeeStart("dev", "").getTime(), launch);
  });

  it("takes a YYYY-MM-DD override in dev, as Taiwan midnight", () => {
    assert.equal(
      resolveListingFeeStart("dev", "2026-11-01").toISOString(),
      "2026-10-31T16:00:00.000Z",
    );
  });

  it("ignores the override outside dev", () => {
    for (const envVersion of ["prod", "", undefined]) {
      assert.equal(
        resolveListingFeeStart(envVersion, "2026-11-01").getTime(),
        launch,
      );
    }
  });

  it("ignores an override that is not a real date", () => {
    for (const override of [
      "2026-02-31",
      "11/01",
      "2026-11-01T00:00",
      "soon",
    ]) {
      assert.equal(resolveListingFeeStart("dev", override).getTime(), launch);
    }
  });
});

describe("listing fee state", () => {
  const store = (overrides: Record<string, unknown> = {}) => ({
    createTime: AFTER_START,
    status: "pending" as const,
    ...overrides,
  });

  it("is exempt before 12/1 and unpaid from 12/1", () => {
    assert.equal(
      listingFeeState(store({ createTime: BEFORE_START })),
      LISTING_FEE_STATE.EXEMPT,
    );
    assert.equal(listingFeeState(store()), LISTING_FEE_STATE.UNPAID);
  });

  it("follows listingFee.status", () => {
    for (const status of ["paid", "waived", "awaiting_payment"] as const) {
      assert.equal(listingFeeState(store({ listingFee: { status } })), status);
    }
  });

  it("lets admins approve only paid, waived or exempt listings", () => {
    assert.ok(isListingFeeSettled(store({ createTime: BEFORE_START })));
    assert.ok(isListingFeeSettled(store({ listingFee: { status: "paid" } })));
    assert.ok(isListingFeeSettled(store({ listingFee: { status: "waived" } })));
    assert.ok(!isListingFeeSettled(store()));
    assert.ok(
      !isListingFeeSettled(
        store({ listingFee: { status: "awaiting_payment" } }),
      ),
    );
  });

  it("only lets sellers pay for chargeable, unsettled listings", () => {
    assert.equal(listingFeeBlocker(store()), null);
    assert.equal(
      listingFeeBlocker(store({ listingFee: { status: "awaiting_payment" } })),
      null,
    );
    assert.equal(listingFeeBlocker(store({ status: "rejected" })), null);
    assert.equal(
      listingFeeBlocker(store({ createTime: BEFORE_START })),
      "exempt",
    );
    assert.equal(
      listingFeeBlocker(store({ listingFee: { status: "paid" } })),
      "settled",
    );
    assert.equal(listingFeeBlocker(store({ status: "sold" })), "status");
    assert.equal(listingFeeBlocker(store({ status: "draft" })), "status");
  });
});

describe("paymentTypeLabel", () => {
  it("names ECPay payment types", () => {
    assert.equal(paymentTypeLabel("Credit_CreditCard"), "信用卡");
    assert.equal(paymentTypeLabel("ATM_LAND"), "綠界 ATM");
    assert.equal(paymentTypeLabel("WebATM_TAISHIN"), "網路 ATM");
    assert.equal(paymentTypeLabel("CVS_CVS"), "超商代碼");
    assert.equal(paymentTypeLabel("BARCODE_BARCODE"), "超商條碼");
    assert.equal(paymentTypeLabel("TWQR_OPAY"), "TWQR 行動支付");
    assert.equal(paymentTypeLabel(undefined), "");
  });
});

describe("listingFeeDates", () => {
  it("turns Timestamps into Dates and leaves absent fields out", () => {
    const paidAt = new Date("2026-12-02T00:00:00Z");
    const result = listingFeeDates({
      listingFee: { status: "paid", paidAt: { toDate: () => paidAt } },
    });
    assert.deepEqual(result, { listingFee: { status: "paid", paidAt } });
    assert.deepEqual(listingFeeDates({}), {});
  });

  it("converts the bundle's acceleration record too", () => {
    const paidAt = new Date("2026-12-02T00:00:00Z");
    const result = listingFeeDates({
      acceleration: {
        plan: "hot",
        source: "bundle",
        paymentId: "p1",
        paidAt: { toDate: () => paidAt },
      },
    });
    assert.deepEqual(result, {
      acceleration: {
        plan: "hot",
        source: "bundle",
        paymentId: "p1",
        paidAt,
      },
    });
  });

  it("converts the 跑馬燈 start too", () => {
    const startedAt = new Date("2026-12-27T00:00:00Z");
    const result = listingFeeDates({
      marquee: { plan: "basic", startedAt: { toDate: () => startedAt } },
    });
    assert.deepEqual(result, { marquee: { plan: "basic", startedAt } });
  });
});

describe("listing fee reminders", () => {
  const listed = new Date("2026-12-02T02:00:00Z");
  const store = (overrides: Record<string, unknown> = {}) => ({
    createTime: listed,
    status: "pending" as const,
    ...overrides,
  });
  const after = (days: number) =>
    new Date(listed.getTime() + days * 24 * 60 * 60 * 1000);

  it("reminds pending and rejected listings that still owe the fee", () => {
    assert.ok(isListingFeeReminderEligible(store()));
    assert.ok(isListingFeeReminderEligible(store({ status: "rejected" })));
    assert.ok(
      isListingFeeReminderEligible(
        store({ listingFee: { status: "awaiting_payment" } }),
      ),
    );
  });

  it("never reminds paid, waived, exempt, approved, sold or draft listings", () => {
    for (const overrides of [
      { listingFee: { status: "paid" } },
      { listingFee: { status: "waived" } },
      { createTime: BEFORE_START },
      { status: "approved" },
      { status: "sold" },
      { status: "draft" },
    ]) {
      assert.ok(!isListingFeeReminderEligible(store(overrides)));
    }
  });

  it("sends the automatic one only from day 3 and only once", () => {
    assert.ok(!isDueForAutoReminder(store(), after(2.9)));
    assert.ok(isDueForAutoReminder(store(), after(3)));
    assert.ok(
      !isDueForAutoReminder(
        store({ listingFeeReminder: { sentCount: 1, lastSentAt: after(1) } }),
        after(5),
      ),
    );
  });
});

describe("listing plans", () => {
  it("prices the bundle as 刊登費 + 熱門加速包 less the discount", () => {
    assert.equal(ACCELERATION_LIST_PRICE, 3200);
    assert.equal(ACCELERATION_BUNDLE_DISCOUNT, 200);
    assert.equal(ACCELERATION_BUNDLE_PRICE, 3000);
    assert.equal(planAmount(LISTING_PLAN.LISTING), 500);
    assert.equal(planAmount(LISTING_PLAN.BUNDLE), 3500);
    // * payments from before plans existed have none
    assert.equal(planAmount(undefined), 500);
  });

  it("accepts only known plans", () => {
    assert.ok(isListingPlan("listing"));
    assert.ok(isListingPlan("bundle"));
    assert.equal(isListingPlan("hot"), false);
    assert.equal(isListingPlan(undefined), false);
  });

  it("gives GA4 one item per thing bought, summing to the amount", () => {
    assert.deepEqual(
      planAnalyticsItems(undefined).map((item) => item.item_id),
      ["listing_fee"],
    );
    const bundle = planAnalyticsItems(LISTING_PLAN.BUNDLE);
    assert.deepEqual(
      bundle.map((item) => item.item_id),
      ["listing_fee", "acceleration_hot"],
    );
    assert.equal(
      bundle.reduce((sum, item) => sum + item.price * item.quantity, 0),
      planAmount(LISTING_PLAN.BUNDLE),
    );
  });
});

describe("listingItemName", () => {
  it("keeps today's name for the listing plan", () => {
    assert.equal(
      listingItemName("範例咖啡廳", LISTING_PLAN.LISTING),
      "Bezold 刊登費－範例咖啡廳",
    );
    assert.equal(listingItemName("echo;", undefined), "Bezold 刊登費");
  });

  it("lists both items for the bundle, split by #", () => {
    assert.equal(
      listingItemName("咖啡|echo<b>店", LISTING_PLAN.BUNDLE),
      "Bezold 刊登費－咖啡 店 500 元 x1#熱門加速包 3000 元 x1",
    );
    assert.equal(
      listingItemName("", LISTING_PLAN.BUNDLE),
      "Bezold 刊登費 500 元 x1#熱門加速包 3000 元 x1",
    );
  });

  it("caps the store name, never the second item", () => {
    const name = listingItemName(
      "一二三四五六七八九十".repeat(6),
      LISTING_PLAN.BUNDLE,
    );
    const [first, second] = name.split("#");
    assert.equal(name.split("#").length, 2);
    assert.equal(second, "熱門加速包 3000 元 x1");
    assert.ok(first.includes("一二三四五六七八九十".repeat(5)));
    assert.ok(!first.includes("一二三四五六七八九十".repeat(6)));
  });

  it("describes the trade by plan", () => {
    assert.equal(listingTradeDesc(undefined), "Bezold 刊登費");
    assert.equal(
      listingTradeDesc(LISTING_PLAN.BUNDLE),
      "Bezold 刊登費＋熱門加速包",
    );
  });
});

describe("accelerationWindow", () => {
  const DAY = 24 * 60 * 60 * 1000;
  const paidAt = new Date("2026-12-10T02:00:00Z");
  const approvedTime = new Date("2026-12-11T02:00:00Z");
  const at = (start: Date, days: number) =>
    new Date(start.getTime() + days * DAY);

  it("waits until the listing is approved", () => {
    const window = accelerationWindow({ paidAt }, at(paidAt, 5));
    assert.equal(window.state, ACCELERATION_STATE.WAITING);
    assert.equal(window.daysLeft, ACCELERATION_BUNDLE_DAYS);
    assert.equal(window.endsAt, null);
  });

  it("runs 30 days from approval", () => {
    const first = accelerationWindow({ paidAt, approvedTime }, approvedTime);
    assert.equal(first.state, ACCELERATION_STATE.RUNNING);
    assert.equal(first.daysLeft, 30);
    assert.equal(first.endsAt?.getTime(), at(approvedTime, 30).getTime());
    assert.equal(
      accelerationWindow({ paidAt, approvedTime }, at(approvedTime, 29.5))
        .daysLeft,
      1,
    );
    const ended = accelerationWindow(
      { paidAt, approvedTime },
      at(approvedTime, 30),
    );
    assert.equal(ended.state, ACCELERATION_STATE.ENDED);
    assert.equal(ended.daysLeft, 0);
  });

  it("starts at payment when the listing was approved before it", () => {
    const earlyApproval = new Date("2026-12-01T02:00:00Z");
    const window = accelerationWindow(
      { paidAt, approvedTime: earlyApproval },
      at(paidAt, 1),
    );
    assert.equal(window.startsAt?.getTime(), paidAt.getTime());
    assert.equal(window.daysLeft, 29);
  });
});

describe("checkoutPlanAction", () => {
  it("creates a payment when none is open", () => {
    assert.deepEqual(checkoutPlanAction([], "listing"), {
      reuseId: null,
      supersedeIds: [],
    });
  });

  it("reuses an open payment for the same plan", () => {
    assert.deepEqual(
      checkoutPlanAction([{ id: "a", plan: "bundle" }], "bundle"),
      { reuseId: "a", supersedeIds: [] },
    );
    // * payments from before plans existed are listing-plan payments
    assert.deepEqual(checkoutPlanAction([{ id: "old" }], "listing"), {
      reuseId: "old",
      supersedeIds: [],
    });
  });

  it("supersedes open payments for the other plan", () => {
    assert.deepEqual(
      checkoutPlanAction(
        [{ id: "old" }, { id: "b", plan: "listing" }],
        "bundle",
      ),
      { reuseId: null, supersedeIds: ["old", "b"] },
    );
  });
});

describe("paidResultAction", () => {
  const base = {
    paymentId: "p2",
    paymentStatus: "pending" as const,
    merchantTradeNo: "BZ2",
  };

  it("pays an unpaid listing", () => {
    assert.equal(paidResultAction(base), "paid");
    assert.equal(
      paidResultAction({
        ...base,
        fee: { status: "awaiting_payment", paymentId: "p1" },
      }),
      "paid",
    );
  });

  it("honours a superseded order while the listing is unpaid", () => {
    assert.equal(
      paidResultAction({ ...base, paymentStatus: "superseded" }),
      "paid",
    );
  });

  it("is idempotent for the same paid order", () => {
    assert.equal(
      paidResultAction({
        ...base,
        paymentStatus: "paid",
        paidMerchantTradeNo: "BZ2",
      }),
      "already_paid",
    );
  });

  it("flags a second order on a paid payment", () => {
    assert.equal(
      paidResultAction({
        ...base,
        paymentStatus: "paid",
        paidMerchantTradeNo: "BZ1",
      }),
      "duplicate_paid",
    );
  });

  it("never lets another payment overwrite a settled listing", () => {
    assert.equal(
      paidResultAction({ ...base, fee: { status: "paid", paymentId: "p1" } }),
      "duplicate_paid",
    );
    assert.equal(
      paidResultAction({ ...base, fee: { status: "waived" } }),
      "duplicate_paid",
    );
  });
});

describe("accelerationLabel", () => {
  it("names each state for admins and sellers", () => {
    assert.equal(
      accelerationLabel({ state: "waiting", daysLeft: 30 }),
      "加速包・待上架",
    );
    assert.equal(
      accelerationLabel({ state: "running", daysLeft: 12 }),
      "加速包・剩 12 天",
    );
    assert.equal(
      accelerationLabel({ state: "ended", daysLeft: 0 }),
      "加速包・已結束",
    );
  });
});

describe("rentWhileWaiting", () => {
  it("is null without a monthly rent", () => {
    assert.equal(rentWhileWaiting(""), null);
    assert.equal(rentWhileWaiting("0"), null);
    assert.equal(rentWhileWaiting("abc"), null);
  });

  it("compares a day of rent with the 刊登費", () => {
    assert.deepEqual(rentWhileWaiting("36000"), {
      perDay: 1200,
      comparison: "不到半天的租金",
    });
    assert.deepEqual(rentWhileWaiting("30000"), {
      perDay: 1000,
      comparison: "半天的租金",
    });
    assert.deepEqual(rentWhileWaiting("21000"), {
      perDay: 700,
      comparison: "不到一天的租金",
    });
    assert.deepEqual(rentWhileWaiting("15000"), {
      perDay: 500,
      comparison: "一天的租金",
    });
    assert.deepEqual(rentWhileWaiting("6000"), {
      perDay: 200,
      comparison: "約 3 天的租金",
    });
  });
});
