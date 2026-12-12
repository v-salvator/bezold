import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildPurchasePayload,
  clientIdFromGaCookie,
  generateClientId,
  isValidClientId,
  isValidSessionId,
  mpEndpoint,
  pickCheckoutClient,
} from "../../lib/analytics/measurementProtocol.ts";

describe("mpEndpoint", () => {
  it("validates in dev and collects in prod", () => {
    assert.equal(
      mpEndpoint(true),
      "https://www.google-analytics.com/debug/mp/collect",
    );
    assert.equal(
      mpEndpoint(false),
      "https://www.google-analytics.com/mp/collect",
    );
  });
});

describe("isValidClientId / isValidSessionId", () => {
  it("accepts gtag's shapes", () => {
    assert.equal(isValidClientId("1234567890.1733011200"), true);
    assert.equal(isValidSessionId("1733011200"), true);
  });

  it("rejects anything else", () => {
    for (const value of [
      "GA1.1.123.456",
      "abc",
      "",
      "123",
      "123.456.789",
      " 123.456",
      123.456,
      null,
      undefined,
    ]) {
      assert.equal(isValidClientId(value), false, String(value));
    }
    for (const value of ["", "abc", "1.2", "GS1.1.123", 123, null]) {
      assert.equal(isValidSessionId(value), false, String(value));
    }
  });
});

describe("clientIdFromGaCookie", () => {
  it("reads gtag's client_id out of the _ga cookie", () => {
    assert.equal(
      clientIdFromGaCookie("GA1.1.1186503438.1796562690"),
      "1186503438.1796562690",
    );
  });

  it("ignores a missing or foreign cookie", () => {
    for (const value of [
      undefined,
      "",
      "1186503438.1796562690",
      "GA1.1.abc.123",
      "GS2.1.s1796562690$o1",
      "GA1.1.1186503438.1796562690.9",
    ]) {
      assert.equal(clientIdFromGaCookie(value), undefined, String(value));
    }
  });
});

describe("generateClientId", () => {
  it("has gtag's client_id shape, stamped with the given time", () => {
    const clientId = generateClientId(1_733_011_200_999);
    assert.equal(isValidClientId(clientId), true);
    assert.match(clientId, /^\d{10}\.1733011200$/);
  });
});

describe("pickCheckoutClient", () => {
  const phone = { clientId: "1.200", sessionId: "200", recordedAt: 200 };
  const desktop = { clientId: "1.100", recordedAt: 100 };
  const laptop = { clientId: "1.300", recordedAt: 300 };

  it("prefers the paid trade number's device", () => {
    assert.deepEqual(
      pickCheckoutClient({ BZA: desktop, BZB: phone, BZC: laptop }, "BZB"),
      phone,
    );
  });

  it("falls back to the latest attempt", () => {
    assert.deepEqual(
      pickCheckoutClient({ BZA: desktop, BZC: laptop, BZB: phone }, "BZX"),
      laptop,
    );
    assert.deepEqual(pickCheckoutClient({ BZA: desktop }, undefined), desktop);
  });

  it("returns null with nothing reported", () => {
    assert.equal(pickCheckoutClient(undefined, "BZA"), null);
    assert.equal(pickCheckoutClient({}, "BZA"), null);
  });
});

describe("buildPurchasePayload", () => {
  it("builds the GA4 purchase hit", () => {
    assert.deepEqual(
      buildPurchasePayload({
        clientId: "1234567890.1733011200",
        sessionId: "1733011200",
        paymentId: "pay123",
        amount: 500,
        paymentType: "Credit_CreditCard",
      }),
      {
        client_id: "1234567890.1733011200",
        events: [
          {
            name: "purchase",
            params: {
              transaction_id: "pay123",
              value: 500,
              currency: "TWD",
              payment_type: "Credit_CreditCard",
              session_id: "1733011200",
              engagement_time_msec: 1,
              items: [
                {
                  item_id: "listing_fee",
                  item_name: "刊登費",
                  price: 500,
                  quantity: 1,
                },
              ],
            },
          },
        ],
      },
    );
  });

  it("leaves out session_id and payment_type when unknown", () => {
    const { params } = buildPurchasePayload({
      clientId: "1.2",
      paymentId: "pay123",
      amount: 500,
      paymentType: "",
    }).events[0];
    assert.equal("session_id" in params, false);
    assert.equal("payment_type" in params, false);
  });

  it("sends the payer's uid as user_id", () => {
    const payload = buildPurchasePayload({
      clientId: "1.2",
      paymentId: "pay123",
      amount: 500,
      paymentType: "",
      userId: "uid123",
    });
    assert.equal(payload.user_id, "uid123");
  });

  it("leaves out user_id when the payer is unknown", () => {
    const payload = buildPurchasePayload({
      clientId: "1.2",
      paymentId: "pay123",
      amount: 500,
      paymentType: "",
    });
    assert.equal("user_id" in payload, false);
  });

  it("lists both items for a 刊登＋熱門加速包 bundle", () => {
    const { params } = buildPurchasePayload({
      clientId: "1.2",
      paymentId: "pay123",
      amount: 3500,
      paymentType: "Credit_CreditCard",
      plan: "bundle",
    }).events[0];
    assert.equal(params.value, 3500);
    assert.deepEqual(params.items, [
      { item_id: "listing_fee", item_name: "刊登費", price: 500, quantity: 1 },
      {
        item_id: "acceleration_hot",
        item_name: "熱門加速包",
        price: 3000,
        quantity: 1,
      },
    ]);
  });
});
