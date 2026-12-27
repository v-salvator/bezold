import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  listingFeePaidEmail,
  listingFeeReminderEmail,
} from "../../lib/payment/emailTemplates.ts";

const stats = { physicalListings: 152, digitalAssets: 3, cities: 14, sold: 17 };

describe("listingFeePaidEmail", () => {
  const email = listingFeePaidEmail({
    appUrl: "https://bezold.example/",
    storeName: "範例<咖啡>廳",
    sellerName: "Katri Huang",
    amountLabel: "NT$500",
    paidDateLabel: "2026/12/02",
    paymentMethodLabel: "綠界 ATM",
    stats,
  });

  it("names the store, amount, date and method", () => {
    assert.match(email.subject, /範例<咖啡>廳/);
    assert.match(email.html, /範例&lt;咖啡&gt;廳/);
    assert.doesNotMatch(email.html, /範例<咖啡>廳/);
    for (const value of [
      "NT$500",
      "2026/12/02",
      "綠界 ATM",
      "Katri Huang 您好",
    ]) {
      assert.ok(email.html.includes(value), value);
      assert.ok(email.text.includes(value), value);
    }
  });

  it("links the acceleration page and shows the counts", () => {
    assert.ok(email.html.includes("https://bezold.example/acceleration"));
    assert.ok(email.html.includes(">152<"));
    assert.ok(email.text.includes("已頂讓 17"));
  });

  it("drops the counts when they could not be read", () => {
    const withoutStats = listingFeePaidEmail({
      appUrl: "https://bezold.example",
      storeName: "店",
      sellerName: "",
      amountLabel: "NT$500",
      paidDateLabel: "2026/12/02",
      paymentMethodLabel: "信用卡",
      stats: null,
    });
    assert.ok(!withoutStats.html.includes("店面刊登"));
    assert.ok(withoutStats.html.includes("您好，"));
  });
  it("names the 熱門加速包 bundle and when its 30 days start", () => {
    const bundle = listingFeePaidEmail({
      appUrl: "https://bezold.example",
      storeName: "範例咖啡廳",
      sellerName: "",
      amountLabel: "NT$3,500",
      paidDateLabel: "2026/12/02",
      paymentMethodLabel: "信用卡",
      stats: null,
      bundle: true,
    });
    assert.match(bundle.subject, /刊登費＋熱門加速包 NT\$3,500/);
    for (const value of ["頂讓刊登＋熱門加速包", "30 天從刊登上架那天開始算"]) {
      assert.ok(bundle.html.includes(value), value);
      assert.ok(bundle.text.includes(value), value);
    }
    // * no upsell for what was just bought
    // * the 跑馬燈 comes with the bundle, never with the listing alone
    assert.ok(bundle.html.includes("跑馬燈"));
    assert.ok(bundle.text.includes("跑馬燈"));
    assert.ok(!email.html.includes("跑馬燈"));
    assert.ok(!email.text.includes("跑馬燈"));
    assert.ok(!bundle.html.includes("了解熱門加速包"));
    assert.ok(!bundle.text.includes("了解熱門加速包"));
    assert.ok(!email.html.includes("30 天從刊登上架那天開始算"));
  });
});

describe("listingFeeReminderEmail", () => {
  const payUrl = "https://bezold.example/pay/pay123";
  const email = listingFeeReminderEmail({
    appUrl: "https://bezold.example",
    storeName: "範例咖啡廳",
    sellerName: "Katri Huang",
    amountLabel: "NT$500",
    listedDateLabel: "2026/12/02",
    payUrl,
    qrImageUrl: "https://bezold.example/api/payments/pay123/qr.png",
    paymentMethods: ["信用卡（一次付清）", "ATM 櫃員機（繳費有效期限 3 天）"],
    stats,
  });

  it("points the button, link and QR at Bezold's own pay page", () => {
    assert.ok(email.html.includes(`href="${payUrl}"`));
    assert.ok(email.html.includes("/api/payments/pay123/qr.png"));
    assert.ok(email.text.includes(payUrl));
    assert.ok(!email.html.includes("p.ecpay.com.tw"));
  });

  it("does not ask the seller to reconcile by hand", () => {
    assert.ok(!email.html.includes("備註"));
    assert.ok(email.html.includes("付款完成後，您會收到付款成功通知信"));
  });

  it("lists the payment methods and the listing date", () => {
    assert.ok(email.html.includes("<li>信用卡（一次付清）</li>"));
    assert.ok(email.html.includes("2026/12/02"));
  });
});
