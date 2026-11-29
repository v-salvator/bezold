"use client";

import { cn } from "@/lib/utils";
import { LISTING_FEE_AMOUNT } from "@/constant/payment";
import { STORE_STATUS, type Store, type StoreStatus } from "@/types";
import { LISTING_FEE_STATE, listingFeeState } from "@/utils/payment";
import PayListingFeeButton from "@/app/(new)/_components/PayListingFeeButton";
import styles from "./ListingFeeStatus.module.css";

// * 刊登費 on a /my-listings card: what is owed and how to pay it. Nothing
// * for exempt listings (created before 12/1) or ones that can't be listed.
export default function ListingFeeStatus({
  store,
  status,
}: {
  store: Store;
  status: StoreStatus;
}) {
  const state = listingFeeState(store);
  if (state === LISTING_FEE_STATE.EXEMPT) return null;
  if (status === STORE_STATUS.SOLD || status === STORE_STATUS.DRAFT)
    return null;

  if (state === LISTING_FEE_STATE.PAID || state === LISTING_FEE_STATE.WAIVED) {
    return (
      <div className={styles.inline}>
        <span className={cn(styles.badge, styles.settled)}>
          {state === LISTING_FEE_STATE.PAID ? "刊登費已付款" : "免付刊登費"}
        </span>
      </div>
    );
  }

  const info = store.listingFee?.paymentInfo;
  return (
    <div className={styles.box}>
      <div className={styles.row}>
        {state === LISTING_FEE_STATE.AWAITING_PAYMENT ? (
          <span className={cn(styles.badge, styles.awaiting)}>待繳費</span>
        ) : (
          <span className={cn(styles.badge, styles.unpaid)}>未付刊登費</span>
        )}
        <span>
          刊登費 NT${LISTING_FEE_AMOUNT.toLocaleString()}，付款後審核通過即上架
        </span>
      </div>

      {state === LISTING_FEE_STATE.AWAITING_PAYMENT && info && (
        <>
          {info.account ? (
            <p className={styles.code}>
              銀行代碼 {info.bankCode}
              <br />
              虛擬帳號 {info.account}
            </p>
          ) : (
            info.paymentNo && (
              <p className={styles.code}>超商繳費代碼 {info.paymentNo}</p>
            )
          )}
          <p className={styles.note}>
            繳費期限 {info.expireDate}。繳費後約數分鐘內會自動更新。
          </p>
        </>
      )}

      <PayListingFeeButton
        storeId={store.id}
        label={
          state === LISTING_FEE_STATE.AWAITING_PAYMENT
            ? "改用其他方式付款"
            : `付款上架 NT$${LISTING_FEE_AMOUNT.toLocaleString()}`
        }
      />
    </div>
  );
}
