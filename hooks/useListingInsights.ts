"use client";

import { useEffect, useState } from "react";
import { onIdTokenChanged } from "firebase/auth";
import { auth } from "@/firebase/client";
import type { ListingInsights } from "@/types";

// * the /sell pay step's numbers for the seller's own listing; null while
// * loading or when the request fails (the screen then hides those blocks)
export function useListingInsights(storeId: string | null) {
  const [insights, setInsights] = useState<ListingInsights | null>(null);

  useEffect(() => {
    if (!storeId) return;
    let cancelled = false;
    const unsubscribe = onIdTokenChanged(auth, async (user) => {
      if (!user) return;
      try {
        const response = await fetch(
          `/api/stores/${storeId}/listing-insights`,
          { headers: { authorization: `Bearer ${await user.getIdToken()}` } },
        );
        if (!response.ok) return;
        const data = (await response.json()) as ListingInsights;
        if (!cancelled) setInsights(data);
      } catch {
        // * the numbers are a nice-to-have; the pay step works without them
      }
    });
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [storeId]);

  return insights;
}
