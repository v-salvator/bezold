// * 刊登完整度 for a seller's listing. No runtime `@/` imports: tests/unit runs
// * this with plain `node --test`.
import {
  COMPLETENESS_DESCRIPTION_MIN,
  COMPLETENESS_PHOTO_MIN,
  COMPLETENESS_SCREENSHOT_MIN,
  DIGITAL_COMPLETENESS_ITEMS,
  PHYSICAL_COMPLETENESS_ITEMS,
  type CompletenessItemCopy,
  type CompletenessKey,
} from "../constant/listingCompleteness.ts";
import { VERIFICATION_IMAGE_MAX_COUNT } from "../constant/image.ts";
import type { Store } from "@/types";

const PHOTO_MAX = 5; // * StoreImageUpload's limit

export type CompletenessInput = Pick<
  Store,
  | "listingType"
  | "images"
  | "verificationImages"
  | "price"
  | "priceNegotiable"
  | "description"
  | "areaPing"
  | "monthlyRent"
  | "operatingYears"
  | "monthlyRevenue"
>;

export interface CompletenessItem extends CompletenessItemCopy {
  done: boolean;
  /** where the seller is now, e.g. 「1 / 5」 or 「目前 32 字」; "" when done */
  progress: string;
}

const descriptionLength = (store: CompletenessInput) =>
  Array.from((store.description ?? "").trim()).length;

// * price 0 + negotiable is 面議; 免頂讓金 and 可面議 both count as filled
const isNegotiableOnly = (store: CompletenessInput) =>
  !store.price && Boolean(store.priceNegotiable);

const isFilledNumber = (value: number | undefined) =>
  typeof value === "number" && Number.isFinite(value);

const isPositive = (value: number | undefined) =>
  isFilledNumber(value) && (value as number) > 0;

const SCORING: Record<
  CompletenessKey,
  (store: CompletenessInput) => { done: boolean; progress: string }
> = {
  images: (store) => {
    const count = (store.images ?? []).length;
    return {
      done: count >= COMPLETENESS_PHOTO_MIN,
      progress: `${count} / ${PHOTO_MAX}`,
    };
  },
  screenshots: (store) => {
    const count = (store.verificationImages ?? []).length;
    return {
      done: count >= COMPLETENESS_SCREENSHOT_MIN,
      progress: `${count} / ${VERIFICATION_IMAGE_MAX_COUNT}`,
    };
  },
  price: (store) => ({
    done: !isNegotiableOnly(store),
    progress: "目前「面議」",
  }),
  description: (store) => {
    const length = descriptionLength(store);
    return {
      done: length >= COMPLETENESS_DESCRIPTION_MIN,
      progress: `目前 ${length} 字`,
    };
  },
  areaPing: (store) => ({ done: isPositive(store.areaPing), progress: "" }),
  monthlyRent: (store) => ({
    done: isPositive(store.monthlyRent),
    progress: "",
  }),
  // * 0 years (未滿一年) is an answer; only a missing value is not
  operatingYears: (store) => ({
    done: isFilledNumber(store.operatingYears),
    progress: "",
  }),
  monthlyRevenue: (store) => ({
    done: isFilledNumber(store.monthlyRevenue),
    progress: "",
  }),
};

export const listingCompleteness = (store: CompletenessInput) => {
  const copies =
    store.listingType === "digital"
      ? DIGITAL_COMPLETENESS_ITEMS
      : PHYSICAL_COMPLETENESS_ITEMS;
  const items: CompletenessItem[] = copies.map((copy) => {
    const { done, progress } = SCORING[copy.key](store);
    return { ...copy, done, progress: done ? "" : progress };
  });
  const doneCount = items.filter((item) => item.done).length;
  return {
    items,
    percent: Math.round((doneCount / items.length) * 100),
  };
};
