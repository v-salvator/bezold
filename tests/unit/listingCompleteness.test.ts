import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  COMPLETENESS_DESCRIPTION_MIN,
  COMPLETENESS_PHOTO_MIN,
} from "../../constant/listingCompleteness.ts";
import { listingCompleteness } from "../../utils/listingCompleteness.ts";

const emptyPhysical = {
  images: [],
  price: 0,
  priceNegotiable: true,
  description: "",
};

const fullPhysical = {
  images: ["a.png", "b.png", "c.png"],
  price: 800000,
  priceNegotiable: false,
  description: "字".repeat(COMPLETENESS_DESCRIPTION_MIN),
  areaPing: 12,
  monthlyRent: 36000,
};

const emptyDigital = {
  listingType: "digital" as const,
  images: [],
  verificationImages: [],
  price: 0,
  priceNegotiable: true,
  description: "短短的",
};

describe("listingCompleteness", () => {
  it("scores an empty physical listing 0% with every item missing", () => {
    const result = listingCompleteness(emptyPhysical);
    assert.equal(result.percent, 0);
    assert.deepEqual(
      result.items.map((item) => item.key),
      ["images", "price", "description", "areaPing", "monthlyRent"],
    );
    assert.ok(result.items.every((item) => !item.done));
    assert.equal(result.items[0].progress, `0 / 5`);
    assert.equal(result.items[1].progress, "目前「面議」");
    assert.equal(result.items[2].progress, "目前 0 字");
  });

  it("scores a full physical listing 100%", () => {
    const result = listingCompleteness(fullPhysical);
    assert.equal(result.percent, 100);
    assert.ok(result.items.every((item) => item.done));
  });

  it("needs the photo and description thresholds, not just any value", () => {
    const result = listingCompleteness({
      ...fullPhysical,
      images: fullPhysical.images.slice(0, COMPLETENESS_PHOTO_MIN - 1),
      description: "字".repeat(COMPLETENESS_DESCRIPTION_MIN - 1),
    });
    const missing = result.items.filter((item) => !item.done);
    assert.deepEqual(
      missing.map((item) => item.key),
      ["images", "description"],
    );
    assert.equal(result.percent, 60);
  });

  it("counts 免頂讓金 and 可面議 as a filled price; only 面議 is missing", () => {
    const priceDone = (price: number, priceNegotiable: boolean) =>
      listingCompleteness({
        ...fullPhysical,
        price,
        priceNegotiable,
      }).items.find((item) => item.key === "price")?.done;
    assert.equal(priceDone(0, false), true);
    assert.equal(priceDone(500000, true), true);
    assert.equal(priceDone(0, true), false);
  });

  it("ignores surrounding whitespace in the description count", () => {
    const result = listingCompleteness({
      ...fullPhysical,
      description: `  ${"字".repeat(COMPLETENESS_DESCRIPTION_MIN - 1)}  \n`,
    });
    assert.equal(
      result.items.find((item) => item.key === "description")?.done,
      false,
    );
  });

  it("rounds the percent", () => {
    const result = listingCompleteness({
      ...emptyDigital,
      verificationImages: ["shot.png"],
    });
    assert.equal(result.percent, 20);
    const twoOfFive = listingCompleteness({
      ...emptyDigital,
      verificationImages: ["shot.png"],
      operatingYears: 0,
    });
    assert.equal(twoOfFive.percent, 40);
  });

  it("uses the digital items for a digital asset", () => {
    const result = listingCompleteness(emptyDigital);
    assert.deepEqual(
      result.items.map((item) => item.key),
      [
        "screenshots",
        "price",
        "description",
        "operatingYears",
        "monthlyRevenue",
      ],
    );
    assert.equal(result.items[0].progress, "0 / 10");
    assert.equal(result.items[2].progress, "目前 3 字");
    const full = listingCompleteness({
      ...emptyDigital,
      verificationImages: ["shot.png"],
      price: 800000,
      priceNegotiable: false,
      description: "字".repeat(COMPLETENESS_DESCRIPTION_MIN),
      operatingYears: 3,
      monthlyRevenue: 150000,
    });
    assert.equal(full.percent, 100);
  });

  it("gives every item a label, a reason, a short name and an anchor", () => {
    for (const store of [emptyPhysical, emptyDigital]) {
      for (const item of listingCompleteness(store).items) {
        assert.ok(item.label && item.why && item.shortLabel && item.anchor);
      }
    }
  });
});
