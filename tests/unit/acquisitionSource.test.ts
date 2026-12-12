import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  acquisitionSourceWriteFields,
  validateAcquisitionSource,
} from "../../utils/acquisitionSource.ts";
import { acquisitionSourceLabel } from "../../constant/acquisitionSource.ts";

describe("validateAcquisitionSource", () => {
  it("requires an answer", () => {
    assert.equal(
      validateAcquisitionSource({
        acquisitionSource: "",
        acquisitionSourceOther: "",
      }),
      "請選擇您從哪裡知道 Bezold",
    );
  });

  it("rejects a value that is not an option", () => {
    assert.equal(
      validateAcquisitionSource({
        acquisitionSource: "tiktok",
        acquisitionSourceOther: "",
      }),
      "請選擇您從哪裡知道 Bezold",
    );
  });

  it("accepts an option", () => {
    assert.equal(
      validateAcquisitionSource({
        acquisitionSource: "threads",
        acquisitionSourceOther: "",
      }),
      null,
    );
  });

  it("requires text for 其他", () => {
    assert.equal(
      validateAcquisitionSource({
        acquisitionSource: "other",
        acquisitionSourceOther: "   ",
      }),
      "請填寫您從哪裡知道 Bezold",
    );
  });

  it("caps 其他 at 100 characters after trimming", () => {
    assert.equal(
      validateAcquisitionSource({
        acquisitionSource: "other",
        acquisitionSourceOther: ` ${"x".repeat(100)} `,
      }),
      null,
    );
    assert.equal(
      validateAcquisitionSource({
        acquisitionSource: "other",
        acquisitionSourceOther: "x".repeat(101),
      }),
      "「其他」請在 100 字以內",
    );
  });
});

describe("acquisitionSourceWriteFields", () => {
  it("drops leftover 其他 text when another option is chosen", () => {
    assert.deepEqual(
      acquisitionSourceWriteFields({
        acquisitionSource: "google_ads",
        acquisitionSourceOther: "typed, then switched",
      }),
      { acquisitionSource: "google_ads", acquisitionSourceOther: "" },
    );
  });

  it("trims 其他 text", () => {
    assert.deepEqual(
      acquisitionSourceWriteFields({
        acquisitionSource: "other",
        acquisitionSourceOther: "  Dcard  ",
      }),
      { acquisitionSource: "other", acquisitionSourceOther: "Dcard" },
    );
  });
});

describe("acquisitionSourceLabel", () => {
  it("labels known values and blanks the rest", () => {
    assert.equal(acquisitionSourceLabel("ai_tool"), "ChatGPT 或 AI 工具");
    assert.equal(acquisitionSourceLabel(undefined), "");
    assert.equal(acquisitionSourceLabel("tiktok"), "");
  });
});
