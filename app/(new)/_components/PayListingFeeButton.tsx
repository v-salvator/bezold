"use client";

import { useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { auth, trackEvent } from "@/firebase/client";
import { LISTING_PLAN } from "@/constant/payment";
import type { ListingPlan } from "@/types";
import PayQrDialog from "./PayQrDialog";
import styles from "./PayListingFeeButton.module.css";

interface StartedPayment {
  paymentId: string;
  payUrl: string; // * absolute, for scanning on another device
}

// * POST /api/payments/listing-fee → the listing's /pay link for `plan`
export const startListingFeePayment = async (
  storeId: string,
  plan: ListingPlan = LISTING_PLAN.LISTING,
): Promise<StartedPayment | null> => {
  const idToken = await auth.currentUser?.getIdToken();
  if (!idToken) return null;
  const response = await fetch("/api/payments/listing-fee", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ storeId, plan }),
  });
  return response.ok ? ((await response.json()) as StartedPayment) : null;
};

// * a desktop with a mouse gets the QR dialog; phones and tablets go straight
// * to the payment page
const prefersQrDialog = () =>
  window.matchMedia("(min-width: 768px) and (pointer: fine)").matches;

// * 付款上架: start (or resume) the listing's checkout, then show the QR
// * dialog (desktop) or go straight to ECPay (phone). Used on /my-listings and
// * the /sell pay step. `plan` picks 刊登 (NT$500) or 刊登＋熱門加速包.
export default function PayListingFeeButton({
  storeId,
  label,
  plan = LISTING_PLAN.LISTING,
  disabled = false,
  size = "default",
}: {
  storeId: string;
  label: ReactNode;
  plan?: ListingPlan;
  disabled?: boolean;
  /** `large`: the /sell pay step's main call to action */
  size?: "default" | "large";
}) {
  const [starting, setStarting] = useState(false);
  const [failed, setFailed] = useState(false);
  const [payment, setPayment] = useState<StartedPayment | null>(null);

  const handleClick = async () => {
    setStarting(true);
    setFailed(false);
    trackEvent("listing_fee_pay_click", { store_id: storeId, plan });
    const started = await startListingFeePayment(storeId, plan).catch(
      () => null,
    );
    if (!started) {
      setFailed(true);
      setStarting(false);
      return;
    }
    if (prefersQrDialog()) {
      setPayment(started);
      setStarting(false);
      return;
    }
    // * same device: a relative link, so dev stays on localhost
    window.location.assign(`/pay/${started.paymentId}`);
  };

  return (
    <div className={cn(styles.wrap, size === "large" && styles.large)}>
      <button
        type="button"
        className={styles.button}
        onClick={handleClick}
        disabled={starting || disabled}
      >
        {starting ? "前往付款中…" : label}
      </button>
      {failed && (
        <p className={styles.error}>無法開始付款，請重新整理後再試一次</p>
      )}
      {payment && (
        <PayQrDialog
          open
          storeId={storeId}
          paymentId={payment.paymentId}
          payUrl={payment.payUrl}
          plan={plan}
          onClose={() => setPayment(null)}
        />
      )}
    </div>
  );
}
