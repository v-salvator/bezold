import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { shouldFilterCityInMemory } from "../../utils/storeQuery.ts";

describe("shouldFilterCityInMemory", () => {
  // * [cities, categories, expected] — Firestore rejects over 30 combinations
  const cases: [number, number, boolean][] = [
    [0, 6, false],
    [1, 6, false],
    [5, 6, false], // exactly 30
    [6, 6, true],
    [6, 5, false], // exactly 30
    [7, 5, true],
    [22, 6, true],
    [22, 1, false], // one chosen category: every city still fits
  ];

  cases.forEach(([cityCount, categoryCount, expected]) => {
    it(`${cityCount} cities × ${categoryCount} categories → ${expected}`, () => {
      assert.equal(
        shouldFilterCityInMemory(cityCount, categoryCount),
        expected,
      );
    });
  });
});
