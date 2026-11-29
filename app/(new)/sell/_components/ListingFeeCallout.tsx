"use client";

import { LISTING_FEE_AMOUNT, LISTING_FEE_START } from "@/constant/payment";
import PayListingFeeButton from "@/app/(new)/_components/PayListingFeeButton";
import styles from "./ListingFeeCallout.module.css";

const FEE = `NT$${LISTING_FEE_AMOUNT.toLocaleString()}`;

// * listings created before 12/1 never pay, so neither the note nor the
// * button shows until then
export const listingFeeApplies = () =>
  Date.now() >= LISTING_FEE_START.getTime();

// * /sell: the fee before submitting, and the pay button once the listing
// * exists (storeId)
export default function ListingFeeCallout({ storeId }: { storeId?: string }) {
  if (!listingFeeApplies()) return null;

  return (
    <div className={styles.callout}>
      <p className={styles.title}>刊登費 {FEE}（一次付費）</p>
      <p className={styles.text}>
        {storeId
          ? "現在付款，審核通過就會上架；也可以稍後到「我的刊登管理」付款。之後編輯刊登不另收費。"
          : "審核通過前需付刊登費。送出後可立即付款，或稍後到「我的刊登管理」付款；之後編輯刊登不另收費。"}
      </p>
      {storeId && (
        <PayListingFeeButton storeId={storeId} label={`付款上架 ${FEE}`} />
      )}
    </div>
  );
}
