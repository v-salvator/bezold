"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { useAtom } from "jotai";
import { onAuthStateChanged } from "firebase/auth";
import { auth, trackEvent } from "@/firebase/client";
import { buyerClubOpenAtom, buyerClubSourceAtom } from "@/atoms/BuyerClubAtom";
import {
  BUYER_CLUB_COPY,
  BUYER_CLUB_DIGITAL_COPY,
  BUYER_CLUB_DIGITAL_CATEGORY,
} from "@/constant/buyerClub";
import {
  buyerClubSignupSource,
  isVisitorOpenedSource,
} from "@/utils/buyerClub";
import BuyerClubForm, {
  useBuyerClubFields,
} from "@/app/(new)/_components/BuyerClubForm";
import styles from "./BuyerClubPopup.module.css";

const SUPPRESS_KEY = "buyerClubPopupSeen";

function todayKey(): string {
  // Local YYYY-MM-DD, not UTC — the once-per-day boundary must fall at the
  // visitor's local midnight. toISOString() would roll over at 00:00 UTC
  // (08:00 in Taiwan), re-opening the popup mid-morning after a dismiss.
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function suppressedToday(): boolean {
  try {
    return localStorage.getItem(SUPPRESS_KEY) === todayKey();
  } catch {
    return false;
  }
}

function markSuppressed(): void {
  try {
    localStorage.setItem(SUPPRESS_KEY, todayKey());
  } catch {
    // Private mode / storage disabled — popup just won't be suppressed. Fine.
  }
}

export default function BuyerClubPopup({
  forceOpen,
  isDigital,
}: {
  forceOpen: boolean;
  isDigital: boolean;
}) {
  // Gate everything on the FIRST resolved auth callback — reading
  // auth.currentUser synchronously would flash the popup for logged-in members
  // while Firebase restores the persisted session.
  const [authReady, setAuthReady] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  // Open state + entry point live in atoms so the seller contact gate — a
  // sibling subtree on the same page — can open this popup.
  const [open, setOpen] = useAtom(buyerClubOpenAtom);
  const [source, setSource] = useAtom(buyerClubSourceAtom);
  const pathname = usePathname();

  // * field values live here, not in the form, so they survive closing and
  // * reopening the popup within one page view
  const fields = useBuyerClubFields();
  const { setCategory } = fields;
  // * submitting: signup() is running. verify: an account was created here,
  // * and the popup stays open on the "check your inbox" step instead of
  // * closing the moment the visitor is signed in.
  const [signupPhase, setSignupPhase] = useState<
    "idle" | "submitting" | "verify"
  >("idle");
  const loading = signupPhase === "submitting";
  const signedUp = signupPhase === "verify";
  // The auth listener below fires mid-signup (before signup() resolves) and
  // would otherwise close the popup; a ref because that closure is stale.
  const keepOpenAfterSignup = useRef(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      const loggedIn = Boolean(firebaseUser);
      setIsLoggedIn(loggedIn);
      setAuthReady(true);
      if (loggedIn) {
        if (!keepOpenAfterSignup.current) setOpen(false);
        return;
      }
      // Logged-out visitor: force-open (paid ad link) bypasses the daily cap;
      // organic visits respect it.
      const shouldOpen = forceOpen || !suppressedToday();
      const autoSource = forceOpen ? "url_force" : "auto";
      setSource(autoSource);
      setOpen(shouldOpen);
      if (shouldOpen) {
        // An organic auto-open counts as today's one showing — mark it now so
        // the cap holds even if the visitor navigates away without dismissing
        // (otherwise every store page would re-open it and re-fire impressions).
        // A force-open (ad landing) deliberately doesn't consume the cap.
        if (!forceOpen) markSuppressed();
        trackEvent("buyer_club_popup_impression", {
          entry_point: autoSource,
        });
      }
    });
    return () => {
      unsubscribe();
      // The atom outlives this component — leaving it open would flash the
      // popup on the next store page before auth resolves there.
      setOpen(false);
    };
  }, [forceOpen, setOpen, setSource]);

  // Lock body scroll while the popup is open.
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  // Close on Escape.
  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") handleDismiss();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, signedUp]);

  // Opened from the locked seller contact block or a digital asset's inquiry
  // button — the visitor asked for this one, so the daily auto-open cap does
  // not apply to it.
  const isVisitorOpened = isVisitorOpenedSource(source);
  // Digital assets are anonymous — never promise the seller's contact details,
  // whichever entry point opened the popup on that page.
  const copy = isDigital ? BUYER_CLUB_DIGITAL_COPY : BUYER_CLUB_COPY;

  // A digital-asset inquiry means the buyer is after a digital asset —
  // preselect it (an earlier choice in this page view is kept).
  useEffect(() => {
    if (open && source === "digital_inquiry")
      setCategory((current) => current || BUYER_CLUB_DIGITAL_CATEGORY);
  }, [open, source, setCategory]);
  // Signing in always returns to the listing being read.
  const loginHref = `/login?redirect=${pathname}`;

  // Leaving the "check your inbox" step — the visitor keeps browsing as a
  // signed-in, not-yet-verified member.
  function finishVerifyStep() {
    keepOpenAfterSignup.current = false;
    setSignupPhase("idle");
    setOpen(false);
  }

  function handleDismiss() {
    if (signedUp) {
      finishVerifyStep();
      return;
    }
    setOpen(false);
    // A popup the visitor opened themselves must not consume the day's
    // auto-open allowance — the cap only governs uninvited interruptions.
    if (!isVisitorOpened) markSuppressed();
    trackEvent("buyer_club_popup_dismiss", { entry_point: source });
  }

  // Nothing until auth resolves, and never for logged-in members — except the
  // visitor who is signing up right here (loading) or was just signed up.
  if (!authReady || (isLoggedIn && !loading && !signedUp)) return null;

  if (!open) {
    return (
      <button
        type="button"
        className={styles.fab}
        onClick={() => {
          setSource("fab");
          setOpen(true);
          trackEvent("buyer_club_popup_impression", {
            entry_point: "fab",
          });
        }}
        aria-label="尋找適合你的下一間店"
      >
        <span className={styles.fabText}>尋找適合你的下一間店</span>
        <span className={styles.fabBadge} aria-hidden="true">
          B
        </span>
      </button>
    );
  }

  return (
    <div
      className={styles.backdrop}
      role="dialog"
      aria-modal="true"
      aria-labelledby="buyerClubTitle"
      onClick={handleDismiss}
    >
      <div
        className={styles.modal}
        onClick={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          className={styles.closeBtn}
          onClick={handleDismiss}
          aria-label="關閉"
        >
          ✕
        </button>

        <aside className={styles.aside}>
          <p className={styles.brand}>✦ BEZOLD BUYER CLUB</p>
          <h2 className={styles.asideTitle}>
            {copy.asideTitle[0]}
            <br />
            {copy.asideTitle[1]}
          </h2>
          <p className={styles.asideLede}>{copy.asideLede}</p>
          <ul className={styles.benefits}>
            {copy.benefits.map((benefit, index) => (
              <li key={benefit}>
                <span className={styles.benefitNum}>
                  {String(index + 1).padStart(2, "0")}
                </span>{" "}
                {benefit}
              </li>
            ))}
          </ul>
          <span className={styles.watermark} aria-hidden="true">
            B
          </span>
        </aside>

        <div className={styles.formPanel}>
          <BuyerClubForm
            fields={fields}
            copy={copy}
            signupSource={buyerClubSignupSource(source)}
            verificationSource="buyer_club_popup"
            redirectPath={pathname}
            loginHref={loginHref}
            headingId="buyerClubTitle"
            onSubmitStart={() => {
              keepOpenAfterSignup.current = true;
              setSignupPhase("submitting");
            }}
            onSignedUp={() => setSignupPhase("verify")}
            onSubmitFailed={() => {
              keepOpenAfterSignup.current = false;
              setSignupPhase("idle");
            }}
            onVerifyDone={finishVerifyStep}
          />
        </div>
      </div>
    </div>
  );
}
