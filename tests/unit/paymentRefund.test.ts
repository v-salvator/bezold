import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { REFUND_NOTE_MAX_LENGTH } from "../../constant/payment.ts";
import {
  paidOrders,
  validateRefund,
  type RefundablePayment,
} from "../../utils/paymentRefund.ts";

const payment = (
  overrides: Partial<RefundablePayment> = {},
): RefundablePayment => ({
  status: "paid",
  amount: 3500,
  paidMerchantTradeNo: "BZ261208000001AAAA",
  paymentDate: "2026/12/08 12:00:00",
  ...overrides,
});

// * 2026-12-20 10:00 in Taipei
const NOW = new Date("2026-12-20T10:00:00+08:00");

const refund = (overrides: Record<string, unknown> = {}) => ({
  merchantTradeNo: "BZ261208000001AAAA",
  amount: 3500,
  refundedOn: "2026-12-15",
  note: "",
  ...overrides,
});

describe("paidOrders", () => {
  it("lists the paid order, then each duplicate, at the payment's amount", () => {
    const orders = paidOrders(
      payment({ duplicatePaid: ["BZ261209000002BBBB"] }),
    );
    assert.deepEqual(orders, [
      { merchantTradeNo: "BZ261208000001AAAA", amount: 3500, duplicate: false },
      { merchantTradeNo: "BZ261209000002BBBB", amount: 3500, duplicate: true },
    ]);
  });

  it("carries each order's refund, without who recorded it", () => {
    const orders = paidOrders(
      payment({
        duplicatePaid: ["BZ261209000002BBBB"],
        refunds: {
          BZ261209000002BBBB: {
            amount: 3500,
            refundedOn: "2026-12-10",
            note: "重複付款",
            recordedBy: "admin-uid",
            recordedAt: new Date() as never,
          },
        },
      }),
    );
    assert.equal(orders[0].refund, undefined);
    assert.deepEqual(orders[1].refund, {
      amount: 3500,
      refundedOn: "2026-12-10",
      note: "重複付款",
    });
  });

  it("lists nothing for an unpaid or a simulated payment", () => {
    assert.deepEqual(paidOrders(payment({ status: "pending" })), []);
    assert.deepEqual(paidOrders(payment({ simulatePaid: true })), []);
  });

  it("lists nothing when the paid order is missing", () => {
    assert.deepEqual(
      paidOrders(payment({ paidMerchantTradeNo: undefined })),
      [],
    );
  });

  it("lists a duplicate that repeats the paid order only once", () => {
    const orders = paidOrders(
      payment({ duplicatePaid: ["BZ261208000001AAAA"] }),
    );
    assert.equal(orders.length, 1);
  });
});

describe("validateRefund", () => {
  it("accepts a full refund of the paid order", () => {
    assert.equal(validateRefund(payment(), refund(), NOW), null);
  });

  it("accepts a partial refund with a note", () => {
    assert.equal(
      validateRefund(
        payment(),
        refund({ amount: 3000, note: "退件，退加速包 3,000" }),
        NOW,
      ),
      null,
    );
  });

  it("accepts a refund of a duplicate order", () => {
    assert.equal(
      validateRefund(
        payment({ duplicatePaid: ["BZ261209000002BBBB"] }),
        refund({ merchantTradeNo: "BZ261209000002BBBB" }),
        NOW,
      ),
      null,
    );
  });

  it("refuses a payment that isn't paid, or is simulated: not_paid", () => {
    assert.equal(
      validateRefund(payment({ status: "awaiting_payment" }), refund(), NOW),
      "not_paid",
    );
    assert.equal(
      validateRefund(payment({ simulatePaid: true }), refund(), NOW),
      "not_paid",
    );
  });

  it("refuses an order that didn't take money: unknown_order", () => {
    assert.equal(
      validateRefund(
        payment({ duplicatePaid: ["BZ261209000002BBBB"] }),
        refund({ merchantTradeNo: "BZ261210000003CCCC" }),
        NOW,
      ),
      "unknown_order",
    );
  });

  it("refuses an amount that isn't a whole number from 1 to the amount: invalid_amount", () => {
    for (const amount of [0, -1, 3501, 12.5, Number.NaN, "500", null]) {
      assert.equal(
        validateRefund(payment(), refund({ amount }), NOW),
        "invalid_amount",
        `amount ${String(amount)}`,
      );
    }
    assert.equal(validateRefund(payment(), refund({ amount: 1 }), NOW), null);
  });

  it("refuses a date that isn't a real YYYY-MM-DD: invalid_date", () => {
    for (const refundedOn of [
      "2026-02-30",
      "2026/12/15",
      "2026-12-5",
      "",
      20261215,
    ]) {
      assert.equal(
        validateRefund(payment(), refund({ refundedOn }), NOW),
        "invalid_date",
        `date ${String(refundedOn)}`,
      );
    }
  });

  it("refuses a date before the payment day: invalid_date", () => {
    assert.equal(
      validateRefund(payment(), refund({ refundedOn: "2026-12-07" }), NOW),
      "invalid_date",
    );
    assert.equal(
      validateRefund(payment(), refund({ refundedOn: "2026-12-08" }), NOW),
      null,
    );
  });

  it("allows today and refuses tomorrow, in Taiwan time: invalid_date", () => {
    // * 2026-12-20 23:30 Taipei is 15:30 UTC on the same day
    const lateEvening = new Date("2026-12-20T15:30:00Z");
    assert.equal(
      validateRefund(
        payment(),
        refund({ refundedOn: "2026-12-20" }),
        lateEvening,
      ),
      null,
    );
    assert.equal(
      validateRefund(
        payment(),
        refund({ refundedOn: "2026-12-21" }),
        lateEvening,
      ),
      "invalid_date",
    );
    // * 2026-12-21 00:30 Taipei is still 12-20 in UTC
    const pastMidnight = new Date("2026-12-20T16:30:00Z");
    assert.equal(
      validateRefund(
        payment(),
        refund({ refundedOn: "2026-12-21" }),
        pastMidnight,
      ),
      null,
    );
  });

  it("refuses a note over the limit: note_too_long", () => {
    assert.equal(
      validateRefund(
        payment(),
        refund({ note: "退".repeat(REFUND_NOTE_MAX_LENGTH + 1) }),
        NOW,
      ),
      "note_too_long",
    );
    assert.equal(
      validateRefund(
        payment(),
        refund({ note: "退".repeat(REFUND_NOTE_MAX_LENGTH) }),
        NOW,
      ),
      null,
    );
  });

  it("refuses a note that isn't text: note_too_long", () => {
    assert.equal(
      validateRefund(payment(), refund({ note: 42 }), NOW),
      "note_too_long",
    );
  });

  it("reports the first problem in the spec's order", () => {
    assert.equal(
      validateRefund(
        payment({ status: "pending" }),
        refund({ merchantTradeNo: "nope", amount: 0 }),
        NOW,
      ),
      "not_paid",
    );
    assert.equal(
      validateRefund(
        payment(),
        refund({ merchantTradeNo: "nope", amount: 0 }),
        NOW,
      ),
      "unknown_order",
    );
    assert.equal(
      validateRefund(payment(), refund({ amount: 0, refundedOn: "bad" }), NOW),
      "invalid_amount",
    );
  });
});
