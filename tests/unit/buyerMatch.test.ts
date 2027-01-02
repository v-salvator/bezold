import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buyerMatches, matchedBuyerSummary } from "../../utils/buyerMatch.ts";
import { BUYER_CLUB_CATEGORIES } from "../../constant/buyerClub.ts";
import { STORE_CATEGORY } from "../../types/StoreCategory.ts";

const cafe = {
  category: "FOOD",
  city: "基隆市",
  price: 800000,
  priceNegotiable: false,
};
const digital = {
  listingType: "digital" as const,
  category: "",
  city: "",
  price: 1200000,
  priceNegotiable: false,
};
const buyer = (category: string, city: string, budgetKey: string) => ({
  category,
  city,
  budgetKey,
});

describe("buyerMatches", () => {
  it("needs the same category, city and a budget that covers the price", () => {
    assert.ok(buyerMatches(buyer("FOOD", "基隆市", "50-100"), cafe));
    assert.equal(
      buyerMatches(buyer("RETAIL", "基隆市", "50-100"), cafe),
      false,
    );
    assert.equal(buyerMatches(buyer("FOOD", "台北市", "50-100"), cafe), false);
    assert.equal(buyerMatches(buyer("FOOD", "基隆市", "0-50"), cafe), false);
  });

  it("matches a 美業 buyer with 美業 stores only, not 其他", () => {
    const { BEAUTY, OTHERS } = STORE_CATEGORY;
    assert.ok(
      BUYER_CLUB_CATEGORIES.some(
        ({ key, label }) => key === BEAUTY && label === "美業",
      ),
    );
    const beautyBuyer = buyer(BEAUTY, "基隆市", "50-100");
    assert.ok(buyerMatches(beautyBuyer, { ...cafe, category: BEAUTY }));
    assert.equal(
      buyerMatches(beautyBuyer, { ...cafe, category: OTHERS }),
      false,
    );
  });

  it("counts a price on a range edge in both ranges", () => {
    const fifty = { ...cafe, price: 500000 };
    assert.ok(buyerMatches(buyer("FOOD", "基隆市", "0-50"), fifty));
    assert.ok(buyerMatches(buyer("FOOD", "基隆市", "50-100"), fifty));
    assert.ok(
      buyerMatches(buyer("FOOD", "基隆市", "200-"), {
        ...cafe,
        price: 90000000,
      }),
    );
  });

  it("matches every budget when the price is 面議", () => {
    const negotiable = { ...cafe, price: 0, priceNegotiable: true };
    for (const budgetKey of ["0-50", "100-150", "200-"]) {
      assert.ok(buyerMatches(buyer("FOOD", "基隆市", budgetKey), negotiable));
    }
  });

  it("puts 免頂讓金 in the lowest budget only", () => {
    const free = { ...cafe, price: 0, priceNegotiable: false };
    assert.ok(buyerMatches(buyer("FOOD", "基隆市", "0-50"), free));
    assert.equal(buyerMatches(buyer("FOOD", "基隆市", "50-100"), free), false);
  });

  it("matches digital assets on the 數位資產 category, any city", () => {
    assert.ok(buyerMatches(buyer("DIGITAL_ASSET", "", "100-150"), digital));
    assert.ok(
      buyerMatches(buyer("DIGITAL_ASSET", "台北市", "100-150"), digital),
    );
    assert.equal(buyerMatches(buyer("FOOD", "", "100-150"), digital), false);
    assert.equal(
      buyerMatches(buyer("DIGITAL_ASSET", "", "100-150"), {
        ...cafe,
        price: 1200000,
      }),
      false,
    );
  });

  it("ignores an unknown budget", () => {
    assert.equal(buyerMatches(buyer("FOOD", "基隆市", "nope"), cafe), false);
  });
});

describe("matchedBuyerSummary", () => {
  const match = buyer("FOOD", "基隆市", "50-100");
  const miss = buyer("RETAIL", "基隆市", "50-100");

  it("counts only, with no rows, below 3 matches", () => {
    assert.deepEqual(matchedBuyerSummary([], cafe), { count: 0, samples: [] });
    assert.deepEqual(matchedBuyerSummary([match, miss, match], cafe), {
      count: 2,
      samples: [],
    });
  });

  it("adds exactly 3 anonymous rows from 3 matches", () => {
    const summary = matchedBuyerSummary(
      [match, match, miss, match, match],
      cafe,
    );
    assert.equal(summary.count, 4);
    assert.deepEqual(summary.samples, [
      { cityLabel: "基隆市", budgetLabel: "50 ~ 100萬" },
      { cityLabel: "基隆市", budgetLabel: "50 ~ 100萬" },
      { cityLabel: "基隆市", budgetLabel: "50 ~ 100萬" },
    ]);
  });

  it("labels a digital buyer with no city as 不限地區", () => {
    const digitalBuyer = buyer("DIGITAL_ASSET", "", "100-150");
    const summary = matchedBuyerSummary(
      [digitalBuyer, digitalBuyer, digitalBuyer],
      digital,
    );
    assert.deepEqual(summary.samples[0], {
      cityLabel: "不限地區",
      budgetLabel: "100 ~ 150萬",
    });
  });
});
