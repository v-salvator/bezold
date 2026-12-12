import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  AUTH_EMAIL_COOLDOWN_MS,
  AUTH_EMAIL_DAILY_LIMIT,
  looksLikeEmail,
  nextSendState,
  ownActionLink,
} from "../../lib/auth/actionLink.ts";
import {
  resetPasswordContent,
  verifyEmailContent,
} from "../../lib/auth/emailTemplates.ts";

const FIREBASE_LINK =
  "https://bezold.firebaseapp.com/__/auth/action?mode=verifyEmail&oobCode=abc-123&apiKey=key&continueUrl=https%3A%2F%2Fwww.bezold.com.tw%2Fverify-email%3Fredirect%3D%252Fsell&lang=en";

describe("ownActionLink", () => {
  it("moves Firebase's link onto our /auth/action page", () => {
    const link = ownActionLink(FIREBASE_LINK, "https://www.bezold.com.tw/");
    assert.ok(link);
    const url = new URL(link);
    assert.equal(url.origin, "https://www.bezold.com.tw");
    assert.equal(url.pathname, "/auth/action");
    assert.equal(url.searchParams.get("mode"), "verifyEmail");
    assert.equal(url.searchParams.get("oobCode"), "abc-123");
    assert.equal(
      url.searchParams.get("continueUrl"),
      "https://www.bezold.com.tw/verify-email?redirect=%2Fsell",
    );
    assert.equal(url.searchParams.get("lang"), "zh-TW");
    assert.equal(url.searchParams.get("apiKey"), null);
  });

  it("keeps a reset link without a continue URL", () => {
    const link = ownActionLink(
      "https://bezold.firebaseapp.com/__/auth/action?mode=resetPassword&oobCode=xyz&apiKey=key",
      "http://localhost:3000",
    );
    assert.equal(
      link,
      "http://localhost:3000/auth/action?mode=resetPassword&oobCode=xyz&lang=zh-TW",
    );
  });

  it("refuses links it can't read", () => {
    assert.equal(ownActionLink("not a url", "https://x.tw"), null);
    assert.equal(
      ownActionLink(
        "https://bezold.firebaseapp.com/__/auth/action?mode=signIn&oobCode=a",
        "https://x.tw",
      ),
      null,
    );
    assert.equal(
      ownActionLink(
        "https://bezold.firebaseapp.com/__/auth/action?mode=verifyEmail",
        "https://x.tw",
      ),
      null,
    );
  });
});

describe("nextSendState", () => {
  const start = 1_000_000_000_000;

  it("allows the first send", () => {
    assert.deepEqual(nextSendState(null, start), {
      ok: true,
      state: { lastSentAt: start, windowStart: start, count: 1 },
    });
  });

  it("refuses a second send within the cooldown", () => {
    const previous = { lastSentAt: start, windowStart: start, count: 1 };
    assert.deepEqual(
      nextSendState(previous, start + AUTH_EMAIL_COOLDOWN_MS - 1),
      { ok: false, reason: "cooldown" },
    );
    const later = nextSendState(previous, start + AUTH_EMAIL_COOLDOWN_MS);
    assert.deepEqual(later, {
      ok: true,
      state: {
        lastSentAt: start + AUTH_EMAIL_COOLDOWN_MS,
        windowStart: start,
        count: 2,
      },
    });
  });

  it("caps sends per day, then resets the window", () => {
    const full = {
      lastSentAt: start + 60 * 60 * 1000,
      windowStart: start,
      count: AUTH_EMAIL_DAILY_LIMIT,
    };
    assert.deepEqual(nextSendState(full, start + 2 * 60 * 60 * 1000), {
      ok: false,
      reason: "daily_limit",
    });
    const nextDay = start + 24 * 60 * 60 * 1000;
    assert.deepEqual(nextSendState(full, nextDay), {
      ok: true,
      state: { lastSentAt: nextDay, windowStart: nextDay, count: 1 },
    });
  });
});

describe("looksLikeEmail", () => {
  it("accepts addresses and rejects junk", () => {
    assert.equal(looksLikeEmail("bezoldtw+136test@gmail.com"), true);
    assert.equal(looksLikeEmail("no-at-sign"), false);
    assert.equal(looksLikeEmail("a b@c.tw"), false);
    assert.equal(looksLikeEmail(`${"a".repeat(250)}@c.tw`), false);
  });
});

describe("auth email templates", () => {
  const link =
    "https://www.bezold.com.tw/auth/action?mode=verifyEmail&oobCode=abc&lang=zh-TW";

  it("verify email has the link, the address and no Firebase host", () => {
    const content = verifyEmailContent({ email: "a@b.tw", link });
    assert.match(content.subject, /驗證/);
    assert.ok(content.html.includes(link.replace(/&/g, "&amp;")));
    assert.ok(content.text.includes(link));
    assert.ok(content.html.includes("a@b.tw"));
    assert.ok(!content.html.includes("firebaseapp.com"));
  });

  it("reset email escapes the address", () => {
    const content = resetPasswordContent({
      email: "<x>@b.tw",
      link: link.replace("verifyEmail", "resetPassword"),
    });
    assert.match(content.subject, /重設/);
    assert.ok(content.html.includes("&lt;x&gt;@b.tw"));
    assert.ok(!content.html.includes("<x>@b.tw"));
  });
});
