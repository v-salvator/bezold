"use client";

import { useEffect, useRef } from "react";
import { getGoogleAnalyticsClientId, type Analytics } from "firebase/analytics";
import { getAnalyticsClient, trackEvent } from "@/firebase/client";
import { planAmount, planAnalyticsItems } from "@/constant/payment";
import type { ListingPlan } from "@/types";
import styles from "./page.module.css";

// * the longest analytics may hold up the hand-off to ECPay
const ANALYTICS_WAIT_MS = 1500;

// * gtag's session_id for this measurement ID; undefined when gtag has none
const getSessionId = (client: Analytics) =>
  new Promise<string | undefined>((resolve) => {
    const gtag = (window as { gtag?: (...args: unknown[]) => void }).gtag;
    const measurementId = client.app.options.measurementId;
    if (typeof gtag !== "function" || !measurementId) return resolve(undefined);
    gtag("get", measurementId, "session_id", (value: unknown) =>
      resolve(value == null ? undefined : String(value)),
    );
  });

// * begin_checkout, then hand the server this browser's GA IDs for the
// * checkout attempt, so the server-side purchase is credited to this visit
const reportCheckout = async (
  paymentId: string,
  merchantTradeNo: string,
  plan: ListingPlan | undefined,
) => {
  const client = await getAnalyticsClient();
  if (!client) return;
  trackEvent("begin_checkout", {
    currency: "TWD",
    value: planAmount(plan),
    items: planAnalyticsItems(plan),
  });
  const [clientId, sessionId] = await Promise.all([
    getGoogleAnalyticsClientId(client),
    getSessionId(client),
  ]);
  const body = JSON.stringify({
    merchantTradeNo,
    clientId,
    ...(sessionId && { sessionId }),
  });
  // * a beacon outlives the navigation to ECPay, so nothing waits on it
  navigator.sendBeacon(
    `/api/payments/${paymentId}/checkout-client`,
    new Blob([body], { type: "application/json" }),
  );
};

// * posts the signed AIO fields to ECPay as soon as the page loads. A real
// * top-level form post — ECPay refuses to run inside an iframe. Analytics
// * gets at most ANALYTICS_WAIT_MS first and never stops the checkout.
export default function AutoSubmitForm({
  action,
  fields,
  paymentId,
  merchantTradeNo,
  plan,
}: {
  action: string;
  fields: Record<string, string>;
  paymentId: string;
  merchantTradeNo: string;
  plan: ListingPlan | undefined;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const submittedRef = useRef(false);

  useEffect(() => {
    const submit = () => {
      if (submittedRef.current) return;
      submittedRef.current = true;
      formRef.current?.submit();
    };
    const timer = window.setTimeout(submit, ANALYTICS_WAIT_MS);
    reportCheckout(paymentId, merchantTradeNo, plan)
      .catch(() => undefined)
      .finally(() => {
        window.clearTimeout(timer);
        submit();
      });
    return () => window.clearTimeout(timer);
  }, [paymentId, merchantTradeNo, plan]);

  return (
    <form ref={formRef} method="post" action={action}>
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <div className={styles.actions}>
        <button type="submit" className={styles.primaryLink}>
          沒有自動跳轉？前往綠界付款
        </button>
      </div>
    </form>
  );
}
