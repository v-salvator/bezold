import { unstable_cache } from "next/cache";
import { db } from "@/firebase/server";
import { COLLECTIONS } from "@/firebase/constants";
import { ACCELERATION_PLANS } from "@/constant/acceleration";
import type { Store } from "@/types";
import {
  type MarqueeItem,
  isInMarquee,
  rotateByMinute,
  toMarqueeItem,
} from "@/utils/marquee";
import {
  formatDigitalTypes,
  formatPriceRange,
  isDigitalAsset,
} from "@/utils/store";
import { mapStoreDoc } from "./store";

const CACHE_SECONDS = 60;
const DAY_MS = 24 * 60 * 60 * 1000;
const LONGEST_DAYS = Math.max(
  ...ACCELERATION_PLANS.map(({ marqueeDays }) => marqueeDays),
);

// * 縣市＋區 only — the street address stays on the store page
const placeOf = (store: Store) =>
  isDigitalAsset(store)
    ? formatDigitalTypes(store.digitalTypes)
    : [store.city, store.district].filter(Boolean).join("");

// * the stores in the 跑馬燈, shared by every page that shows it. Two
// * single-field queries (no composite index); the exact days per plan and the
// * status are checked in memory.
const getRunningItems = unstable_cache(
  async (): Promise<MarqueeItem[]> => {
    const now = new Date();
    const storesRef = db.collection(COLLECTIONS.STORE);
    const snapshots = await Promise.all([
      storesRef.where("acceleration.source", "==", "bundle").get(),
      storesRef
        .where(
          "marquee.startedAt",
          ">=",
          new Date(now.getTime() - LONGEST_DAYS * DAY_MS),
        )
        .get(),
    ]);
    // * keyed by id: a store can match both queries
    const storesById = new Map(
      snapshots
        .flatMap((snapshot) => snapshot.docs)
        .map((doc) => [doc.id, mapStoreDoc(doc)]),
    );
    return Array.from(storesById.values())
      .filter((store) => isInMarquee(store, now))
      .map((store) =>
        toMarqueeItem(store, {
          place: placeOf(store),
          price: formatPriceRange(
            store.price,
            store.priceMax,
            store.priceNegotiable,
          ),
        }),
      );
  },
  ["marquee-items", COLLECTIONS.STORE],
  { revalidate: CACHE_SECONDS },
);

// * [] when Firestore fails: the row is an extra, never a reason for a page
// * to break. Caught out here so the failure isn't cached.
export const getMarqueeItems = async (): Promise<MarqueeItem[]> => {
  try {
    return rotateByMinute(await getRunningItems());
  } catch (error) {
    console.error("getMarqueeItems failed", error);
    return [];
  }
};
