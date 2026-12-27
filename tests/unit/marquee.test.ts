import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  MARQUEE_STATE,
  isInMarquee,
  marqueeWindow,
  rotateByMinute,
  toMarqueeItem,
} from "../../utils/marquee.ts";
import { ACCELERATION_PLANS } from "../../constant/acceleration.ts";
import { ACCELERATION_BUNDLE_DAYS } from "../../constant/payment.ts";
import { STORE_STATUS } from "../../types/StoreStatus.ts";
import type { AccelerationPlanId } from "../../constant/acceleration.ts";

const DAY = 24 * 60 * 60 * 1000;
const start = new Date("2026-12-27T02:00:00Z");
const after = (days: number) => new Date(start.getTime() + days * DAY);
const justBefore = (days: number) => new Date(after(days).getTime() - 1);

const bundle = (paidAt = start) => ({
  acceleration: {
    plan: "hot" as const,
    source: "bundle" as const,
    paymentId: "p1",
    paidAt,
  },
});
const switchedOn = (plan: AccelerationPlanId, startedAt = start) => ({
  marquee: { plan, startedAt },
});
const approved = { status: STORE_STATUS.APPROVED, approvedTime: start };

describe("marqueeDays", () => {
  it("is 7 days for 基礎 and 30 for 熱門 and 急售", () => {
    assert.deepEqual(
      ACCELERATION_PLANS.map(({ id, marqueeDays }) => [id, marqueeDays]),
      [
        ["basic", 7],
        ["hot", 30],
        ["urgent", 30],
      ],
    );
  });

  it("is the number each plan promises sellers", () => {
    for (const { features, marqueeDays } of ACCELERATION_PLANS)
      assert.ok(features.includes(`跑馬燈曝光 ${marqueeDays} 天`));
  });

  it("gives the bundle the same days as its 加速包 period", () => {
    const hotPlan = ACCELERATION_PLANS.find(({ id }) => id === "hot");
    assert.equal(hotPlan?.marqueeDays, ACCELERATION_BUNDLE_DAYS);
  });
});

describe("isInMarquee", () => {
  it("shows an approved bundle store for 30 days", () => {
    const store = { ...approved, ...bundle() };
    assert.equal(isInMarquee(store, start), true);
    assert.equal(isInMarquee(store, justBefore(30)), true);
    assert.equal(isInMarquee(store, after(30)), false);
  });

  for (const [plan, days] of [
    ["basic", 7],
    ["hot", 30],
    ["urgent", 30],
  ] as const) {
    it(`shows a store switched on as ${plan} for ${days} days`, () => {
      const store = { ...approved, ...switchedOn(plan) };
      assert.equal(isInMarquee(store, start), true);
      assert.equal(isInMarquee(store, justBefore(days)), true);
      assert.equal(isInMarquee(store, after(days)), false);
    });
  }

  it("hides a store that never paid", () => {
    assert.equal(isInMarquee(approved, start), false);
  });

  it("hides a paid bundle that was never approved", () => {
    const store = { status: STORE_STATUS.PENDING, ...bundle() };
    assert.equal(isInMarquee(store, after(1)), false);
  });

  for (const status of [
    STORE_STATUS.PENDING,
    STORE_STATUS.REJECTED,
    STORE_STATUS.DRAFT,
    STORE_STATUS.SOLD,
    undefined,
  ]) {
    it(`hides a store with days left whose status is ${status}`, () => {
      const paid = { approvedTime: start, ...bundle(), ...switchedOn("hot") };
      assert.equal(isInMarquee({ ...paid, status }, after(1)), false);
    });
  }

  it("hides a store switched on with an unknown plan", () => {
    const store = {
      ...approved,
      ...switchedOn("gold" as AccelerationPlanId),
    };
    assert.equal(isInMarquee(store, after(1)), false);
  });
});

describe("marqueeWindow", () => {
  it("is off without a paid period", () => {
    const period = marqueeWindow(approved, start);
    assert.equal(period.state, MARQUEE_STATE.OFF);
    assert.equal(period.endsAt, null);
  });

  it("waits for approval on a new bundle", () => {
    const period = marqueeWindow(bundle(), after(1));
    assert.equal(period.state, MARQUEE_STATE.WAITING);
  });

  it("gives the dates, days left and plan of a switched-on store", () => {
    const period = marqueeWindow(
      { ...approved, ...switchedOn("basic") },
      after(1.5),
    );
    assert.deepEqual(period, {
      state: MARQUEE_STATE.RUNNING,
      source: "switch",
      daysLeft: 6,
      startsAt: start,
      endsAt: after(7),
    });
  });

  it("uses whichever of the two periods ends later", () => {
    const bundleLonger = { ...approved, ...bundle(), ...switchedOn("basic") };
    assert.equal(marqueeWindow(bundleLonger, after(1)).source, "bundle");
    assert.equal(isInMarquee(bundleLonger, after(20)), true);

    const switchLonger = {
      ...approved,
      ...bundle(),
      ...switchedOn("hot", after(10)),
    };
    assert.equal(marqueeWindow(switchLonger, after(11)).source, "switch");
    assert.equal(isInMarquee(switchLonger, after(35)), true);
  });

  it("never shows more days than the plan has when the clocks differ", () => {
    const slowClock = new Date(start.getTime() - 5000);
    const period = marqueeWindow(
      { ...approved, ...switchedOn("basic") },
      slowClock,
    );
    assert.equal(period.daysLeft, 7);
  });

  it("is ended once the days are over", () => {
    const period = marqueeWindow(
      { ...approved, ...switchedOn("basic") },
      after(8),
    );
    assert.equal(period.state, MARQUEE_STATE.ENDED);
    assert.equal(period.daysLeft, 0);
  });
});

describe("rotateByMinute", () => {
  const minute = (count: number) => new Date(count * 60 * 1000);

  it("moves the starting point one place a minute and wraps around", () => {
    const items = ["a", "b", "c"];
    assert.deepEqual(rotateByMinute(items, minute(0)), ["a", "b", "c"]);
    assert.deepEqual(rotateByMinute(items, minute(1)), ["b", "c", "a"]);
    assert.deepEqual(rotateByMinute(items, minute(2)), ["c", "a", "b"]);
    assert.deepEqual(rotateByMinute(items, minute(3)), ["a", "b", "c"]);
  });

  it("copes with no items", () => {
    assert.deepEqual(rotateByMinute([], minute(5)), []);
  });
});

describe("toMarqueeItem", () => {
  it("carries four public fields and nothing else from the store", () => {
    const store = {
      id: "s1",
      storeName: "巷弄老宅咖啡廳",
      ...approved,
      ...bundle(),
      location: "某某路 1 號",
      userInfo: { phone: "0912-345-678" },
    };
    assert.deepEqual(
      toMarqueeItem(store, { place: "台北市大安區", price: "NT$ 168 萬" }),
      {
        id: "s1",
        name: "巷弄老宅咖啡廳",
        place: "台北市大安區",
        price: "NT$ 168 萬",
      },
    );
  });
});
