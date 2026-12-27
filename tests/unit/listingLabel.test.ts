import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { shortStoreName, splitPriceLabel } from "../../utils/listingLabel.ts";

describe("splitPriceLabel", () => {
  it("takes （可面議） off the amount", () => {
    assert.deepEqual(splitPriceLabel("NT$ 25 萬（可面議）"), {
      amount: "NT$ 25 萬",
      negotiable: true,
    });
  });

  it("leaves other labels alone", () => {
    for (const label of ["NT$ 50–100 萬", "面議", "免頂讓金"])
      assert.deepEqual(splitPriceLabel(label), {
        amount: label,
        negotiable: false,
      });
  });
});

describe("shortStoreName", () => {
  it("drops the pitch after the bar", () => {
    assert.equal(
      shortStoreName("台北古亭咖啡廳頂讓｜1F＋B1 共 32 坪，完整設備"),
      "台北古亭咖啡廳頂讓",
    );
  });

  it("only drops the brackets when the name starts with one", () => {
    assert.equal(
      shortStoreName("【板橋｜咖啡甜點店 頂讓】三鐵共構板橋站旁"),
      "板橋｜咖啡甜點店 頂讓 三鐵共構板橋站旁",
    );
  });

  it("never returns an empty name", () => {
    assert.equal(shortStoreName("永和豆漿大王"), "永和豆漿大王");
    assert.equal(shortStoreName("｜急頂"), "｜急頂");
  });
});
