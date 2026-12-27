// * no runtime `@/` imports here — tests/unit runs this file with plain
// * `node --test`, which cannot resolve the alias. Type-only imports are fine.
import { ACCELERATION_PLANS } from "../constant/acceleration.ts";
import { STORE_STATUS } from "../types/StoreStatus.ts";
import { ACCELERATION_STATE, accelerationWindow } from "./payment.ts";
import type { Store } from "@/types";

const DAY_MS = 24 * 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;

type MarqueeSource = Pick<
  Store,
  "status" | "approvedTime" | "acceleration" | "marquee"
>;

export const MARQUEE_STATE = {
  OFF: "off", // * no 加速包, or never switched on
  ...ACCELERATION_STATE,
} as const;

export interface MarqueeWindow {
  state: (typeof MARQUEE_STATE)[keyof typeof MARQUEE_STATE];
  // * "bundle" runs by itself; "switch" was turned on by an admin
  source: "bundle" | "switch" | null;
  daysLeft: number;
  startsAt: Date | null;
  endsAt: Date | null;
}

export const marqueeDaysOf = (planId: string) =>
  ACCELERATION_PLANS.find(({ id }) => id === planId)?.marqueeDays ?? 0;

const switchWindow = (
  { plan, startedAt }: NonNullable<Store["marquee"]>,
  now: Date,
): MarqueeWindow => {
  const days = marqueeDaysOf(plan);
  const endsAt = new Date(startedAt.getTime() + days * DAY_MS);
  const remaining = Math.ceil((endsAt.getTime() - now.getTime()) / DAY_MS);
  // * capped: startedAt is the server's clock, `now` may be a slower one
  const daysLeft = Math.min(days, Math.max(0, remaining));
  return {
    state: daysLeft > 0 ? MARQUEE_STATE.RUNNING : MARQUEE_STATE.ENDED,
    source: "switch",
    daysLeft,
    startsAt: startedAt,
    endsAt,
  };
};

// * the store's paid 跑馬燈 period: the 熱門加速包 bundle's own 30 days, or the
// * days an admin switched on. With both, the one that ends later.
export const marqueeWindow = (
  { approvedTime, acceleration, marquee }: MarqueeSource,
  now = new Date(),
): MarqueeWindow => {
  const bundled: MarqueeWindow | null = acceleration
    ? {
        ...accelerationWindow(
          { approvedTime, paidAt: acceleration.paidAt },
          now,
        ),
        source: "bundle",
      }
    : null;
  const switched = marquee ? switchWindow(marquee, now) : null;

  if (bundled && switched) {
    const bundleEnd = bundled.endsAt?.getTime() ?? 0;
    return switched.endsAt!.getTime() > bundleEnd ? switched : bundled;
  }
  return (
    bundled ??
    switched ?? {
      state: MARQUEE_STATE.OFF,
      source: null,
      daysLeft: 0,
      startsAt: null,
      endsAt: null,
    }
  );
};

// * a listing leaves the row the moment it stops being buyable, even with
// * paid days left
export const isInMarquee = (store: MarqueeSource, now = new Date()) =>
  store.status === STORE_STATUS.APPROVED &&
  marqueeWindow(store, now).state === MARQUEE_STATE.RUNNING;

// * every seller paid the same way, so a different one leads each minute
export const rotateByMinute = <Item>(
  items: Item[],
  now = new Date(),
): Item[] => {
  if (items.length === 0) return [];
  const offset = Math.floor(now.getTime() / MINUTE_MS) % items.length;
  return [...items.slice(offset), ...items.slice(0, offset)];
};

// * the page the 跑馬燈 is on, sent with `marquee_store_click`
export type MarqueePage = "home" | "store_list" | "digital_assets";

// * all the browser ever gets about a store in the 跑馬燈
export interface MarqueeItem {
  id: string;
  name: string;
  place: string;
  price: string;
}

export const toMarqueeItem = (
  { id, storeName }: Pick<Store, "id" | "storeName">,
  { place, price }: Pick<MarqueeItem, "place" | "price">,
): MarqueeItem => ({ id, name: storeName, place, price });
