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
  sanitizeItemText,
  taiwanDateTime,
} from "../../lib/ecpay/aio.ts";
import type { EcpayConfig } from "../../lib/ecpay/config.ts";
import {
  LISTING_FEE_STATE,
  isDueForAutoReminder,
  isListingFeeReminderEligible,
  isListingFeeSettled,
  listingFeeBlocker,
  listingFeeDates,
  listingFeeState,
  paymentTypeLabel,
} from "../../utils/payment.ts";
import { resolveListingFeeStart } from "../../constant/payment.ts";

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
