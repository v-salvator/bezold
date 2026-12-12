import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { nextPath, parseActionParams } from "../../lib/auth/action.ts";
import { safeRedirectPath } from "../../lib/auth/redirect.ts";

const paramsOf = (query: string) => new URLSearchParams(query);

describe("parseActionParams", () => {
  it("reads Firebase's action link", () => {
    assert.deepEqual(
      parseActionParams(
        paramsOf(
          "mode=verifyEmail&oobCode=abc&apiKey=key&continueUrl=https%3A%2F%2Fbezold.com.tw%2Fverify-email&lang=zh-TW",
        ),
      ),
      {
        mode: "verifyEmail",
        oobCode: "abc",
        continueUrl: "https://bezold.com.tw/verify-email",
      },
    );
  });

  it("accepts the three modes the page handles", () => {
    for (const mode of ["verifyEmail", "resetPassword", "recoverEmail"]) {
      assert.equal(
        parseActionParams(paramsOf(`mode=${mode}&oobCode=abc`))?.mode,
        mode,
      );
    }
  });

  it("has no continueUrl when the link carries none", () => {
    assert.equal(
      parseActionParams(paramsOf("mode=resetPassword&oobCode=abc"))
        ?.continueUrl,
      null,
    );
  });

  it("rejects a missing code or an unknown mode", () => {
    assert.equal(parseActionParams(paramsOf("mode=verifyEmail")), null);
    assert.equal(
      parseActionParams(paramsOf("mode=verifyEmail&oobCode=")),
      null,
    );
    assert.equal(parseActionParams(paramsOf("mode=signIn&oobCode=abc")), null);
    assert.equal(parseActionParams(paramsOf("")), null);
  });
});

describe("nextPath", () => {
  it("keeps the path and query of the continue URL", () => {
    assert.equal(
      nextPath(
        "https://bezold.com.tw/verify-email?redirect=%2Fsell",
        "/fallback",
      ),
      "/verify-email?redirect=%2Fsell",
    );
  });

  // * dev emails carry a localhost continue URL; only the path is used
  it("ignores the continue URL's origin", () => {
    assert.equal(
      nextPath("http://localhost:3000/login?reset=done", "/fallback"),
      "/login?reset=done",
    );
    assert.equal(nextPath("https://evil.example/x", "/fallback"), "/x");
  });

  it("falls back when the URL is missing or unusable", () => {
    assert.equal(nextPath(null, "/fallback"), "/fallback");
    assert.equal(nextPath("", "/fallback"), "/fallback");
    assert.equal(nextPath("not a url", "/fallback"), "/fallback");
    assert.equal(nextPath("javascript:alert(1)", "/fallback"), "/fallback");
  });

  it("never yields a path that leaves the site", () => {
    assert.equal(
      nextPath("https://bezold.com.tw//evil.example/x", "/fallback"),
      "/fallback",
    );
    assert.equal(
      nextPath("https://bezold.com.tw/\\evil.example/x", "/fallback"),
      "/fallback",
    );
  });
});

describe("safeRedirectPath", () => {
  it("keeps same-site paths", () => {
    assert.equal(safeRedirectPath("/sell?type=digital"), "/sell?type=digital");
  });

  it("refuses anything a browser could read as another host", () => {
    for (const path of [
      "https://evil.example",
      "//evil.example",
      "/\\evil.example",
      "evil",
      "",
      null,
      undefined,
    ]) {
      assert.equal(safeRedirectPath(path), "/store-list");
    }
  });
});
