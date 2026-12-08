import { NextRequest, NextResponse } from "next/server";
import { unstable_cache } from "next/cache";
import { verifyUserToken } from "@/lib/verifyUserToken";
import { getRawStoreById, getSiteStats } from "@/firebase/serverUtils/store";
import {
  countBuyerClubMembers,
  listBuyerProfiles,
} from "@/firebase/serverUtils/user";
import { matchedBuyerSummary } from "@/utils/buyerMatch";
import { isDigitalAsset } from "@/utils/store";
import type { ListingInsights, Store } from "@/types";

export const dynamic = "force-dynamic";

const INSIGHTS_CACHE_SECONDS = 600;

type MatchInput = Pick<
  Store,
  "category" | "city" | "price" | "priceNegotiable" | "listingType"
>;

// * null when Firestore fails: the pay step then hides the stats band
const siteNumbers = async (
  digital: boolean,
): Promise<ListingInsights["site"]> => {
  try {
    const [stats, buyerClubMembers] = await Promise.all([
      getSiteStats(),
      countBuyerClubMembers(),
    ]);
    if (!stats) return null;
    return {
      // * 累計刊登: digital listings count stores and digital assets together
      listings: digital
        ? stats.physicalListings + stats.digitalAssets
        : stats.physicalListings,
      buyerClubMembers,
      sold: stats.sold,
    };
  } catch (error) {
    console.error("listing-insights site numbers failed", error);
    return null;
  }
};

// * keyed on the listing's matchable fields, so an edit is never served a
// * stale match for more than the cache window
const buildInsights = unstable_cache(
  async (matchInput: MatchInput): Promise<ListingInsights> => {
    const [site, profiles] = await Promise.all([
      siteNumbers(isDigitalAsset(matchInput)),
      listBuyerProfiles(),
    ]);
    return { site, matchedBuyers: matchedBuyerSummary(profiles, matchInput) };
  },
  ["listing-insights"],
  { revalidate: INSIGHTS_CACHE_SECONDS },
);

// * GET: the /sell pay step's numbers for one of the caller's own listings —
// * site stats and how many buyer-club members match it. Never a buyer's
// * identity or contact.
export async function GET(
  request: NextRequest,
  { params }: { params: { storeId: string } },
) {
  const { decoded, error } = await verifyUserToken(request);
  if (error) return error;

  const store = await getRawStoreById(params.storeId);
  if (!store || store.user !== decoded.uid) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const insights = await buildInsights({
    category: store.category ?? "",
    city: store.city ?? "",
    price: store.price ?? 0,
    priceNegotiable: Boolean(store.priceNegotiable),
    listingType: store.listingType ?? "physical",
  });
  return NextResponse.json(insights);
}
