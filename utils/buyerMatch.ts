// * which buyer-club members are looking for a business like this listing.
// * No runtime `@/` imports: tests/unit runs this with plain `node --test`.
import { amountItems } from "../constant/amount.ts";
import { BUYER_CLUB_DIGITAL_CATEGORY } from "../constant/buyerClub.ts";
import type { BuyerProfile } from "@/types/User";
import type { Store } from "@/types";

const TEN_THOUSAND = 10000;
// * fewer matches than this show a count only: one or two rows look thin
export const MATCHED_BUYER_SAMPLE_SIZE = 3;

type MatchableStore = Pick<
  Store,
  "category" | "city" | "price" | "priceNegotiable" | "listingType"
>;

export interface MatchedBuyerSummary {
  count: number;
  // * exactly MATCHED_BUYER_SAMPLE_SIZE rows from that many matches, else none;
  // * labels only, never who the buyer is
  samples: { cityLabel: string; budgetLabel: string }[];
}

const isNegotiable = (store: MatchableStore) =>
  store.price === 0 && Boolean(store.priceNegotiable);

export const buyerMatches = (
  profile: BuyerProfile,
  store: MatchableStore,
): boolean => {
  const budget = amountItems.find((item) => item.key === profile.budgetKey);
  if (!budget) return false;

  if (store.listingType === "digital") {
    if (profile.category !== BUYER_CLUB_DIGITAL_CATEGORY) return false;
  } else {
    if (!store.category || profile.category !== store.category) return false;
    if (!store.city || profile.city !== store.city) return false;
  }

  // * 面議 fits any budget; otherwise the price (lower bound) is in the range
  if (isNegotiable(store)) return true;
  const [minimum, maximum] = budget.value;
  const price = store.price ?? 0;
  return price >= minimum * TEN_THOUSAND && price <= maximum * TEN_THOUSAND;
};

export const matchedBuyerSummary = (
  profiles: BuyerProfile[],
  store: MatchableStore,
): MatchedBuyerSummary => {
  const matches = profiles.filter((profile) => buyerMatches(profile, store));
  const samples =
    matches.length >= MATCHED_BUYER_SAMPLE_SIZE
      ? matches.slice(0, MATCHED_BUYER_SAMPLE_SIZE).map((profile) => ({
          cityLabel: profile.city || "不限地區",
          budgetLabel:
            amountItems.find((item) => item.key === profile.budgetKey)?.label ??
            "",
        }))
      : [];
  return { count: matches.length, samples };
};
