import { NextRequest, NextResponse } from "next/server";
import { verifyAdminToken } from "@/lib/verifyAdminToken";
import {
  findPaidPayments,
  findStoresCreatedSince,
} from "@/firebase/serverUtils/payment";
import { LISTING_FEE_START } from "@/constant/payment";
import type { ListingSourcesResponse } from "@/types";
import {
  toListingSourceListing,
  toListingSourcePayment,
} from "@/utils/listingSources";

export const dynamic = "force-dynamic";

// * 刊登來源 (issue #144): listings since 刊登費 started and every paid
// * payment, trimmed to what the report needs. The page does the math.
export async function GET(request: NextRequest) {
  const { error } = await verifyAdminToken(request);
  if (error) return error;

  try {
    const [stores, paidPayments] = await Promise.all([
      findStoresCreatedSince(LISTING_FEE_START),
      findPaidPayments(),
    ]);
    const body: ListingSourcesResponse = {
      listings: stores.map(toListingSourceListing),
      payments: paidPayments.map(toListingSourcePayment),
    };
    return NextResponse.json(body, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    console.error("Failed to load listing sources", err);
    return NextResponse.json(
      { error: "Failed to load listing sources" },
      { status: 500 },
    );
  }
}
