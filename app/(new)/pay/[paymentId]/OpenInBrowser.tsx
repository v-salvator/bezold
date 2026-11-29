"use client";

import { useState } from "react";
import styles from "./page.module.css";

// * LINE's in-app browser can't post the payment form to ECPay
// * ("MerchantID is Null"), so the seller copies the link into a real browser
export default function OpenInBrowser({ payUrl }: { payUrl: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(payUrl);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <>
      <p className={styles.urlBox}>{payUrl}</p>
      <div className={styles.actions}>
        <button
          type="button"
          className={styles.primaryLink}
          onClick={handleCopy}
        >
          {copied ? "已複製連結" : "複製付款連結"}
        </button>
      </div>
    </>
  );
}
