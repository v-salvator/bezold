"use client";

import { useEffect } from "react";
import { onIdTokenChanged } from "firebase/auth";
import { setUserId } from "firebase/analytics";
import { auth, getAnalyticsClient } from "@/firebase/client";

/**
 * Sets GA4 `user_id` to the Firebase uid while someone is signed in and clears
 * it on sign-out, so GA4 can join one seller's browsers (e.g. signed up in
 * LINE's in-app browser, paid in Safari) into one user. Only the uid is ever
 * sent: never email, phone or name. Mounted once in the root layout.
 */
export default function AnalyticsUserId() {
  useEffect(() => {
    // * onIdTokenChanged also fires on every hourly token refresh; only a
    // * change of user needs a new gtag config
    let currentUid: string | null = null;
    const unsubscribe = onIdTokenChanged(auth, async (firebaseUser) => {
      const uid = firebaseUser?.uid ?? null;
      if (uid === currentUid) return;
      // * like AnalyticsTracker: analytics never loads on the admin dashboard
      if (window.location.pathname.startsWith("/admin")) return;
      currentUid = uid;
      const client = await getAnalyticsClient();
      if (!client) return;
      setUserId(client, uid);
    });
    return unsubscribe;
  }, []);

  return null;
}
