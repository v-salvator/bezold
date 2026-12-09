"use client";

import { useEffect, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import QRCode from "qrcode";
import { trackEvent } from "@/firebase/client";
import {
  ACCELERATION_BUNDLE_ITEM_NAME,
  LISTING_PLAN,
  planAmount,
} from "@/constant/payment";
import type { ListingPlan } from "@/types";
import siteStyles from "@/app/(new)/layout.module.css";
import styles from "./PayQrDialog.module.css";

// * desktop: scan to pay on a phone, or carry on here
export default function PayQrDialog({
  open,
  storeId,
  paymentId,
  payUrl,
  plan = LISTING_PLAN.LISTING,
  onClose,
}: {
  open: boolean;
  storeId: string;
  paymentId: string;
  payUrl: string;
  plan?: ListingPlan;
  onClose: () => void;
}) {
  const anchorRef = useRef<HTMLSpanElement>(null);
  // * portal into the site root so the dialog keeps the font tokens
  const [container, setContainer] = useState<HTMLElement | null>(null);
  const [qrImage, setQrImage] = useState<string | null>(null);

  useEffect(() => {
    setContainer(
      anchorRef.current?.closest<HTMLElement>(`.${siteStyles.root}`) ?? null,
    );
  }, []);

  useEffect(() => {
    if (!open) return;
    trackEvent("listing_fee_qr_open", { store_id: storeId });
    QRCode.toDataURL(payUrl, { width: 440, margin: 1 })
      .then(setQrImage)
      .catch(() => setQrImage(null));
  }, [open, payUrl, storeId]);

  return (
    <>
      <span ref={anchorRef} hidden />
      <Dialog.Root open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
        <Dialog.Portal container={container}>
          <Dialog.Overlay className={styles.overlay} />
          <Dialog.Content
            className={styles.content}
            aria-describedby={undefined}
          >
            <Dialog.Close className={styles.close} aria-label="關閉">
              ✕
            </Dialog.Close>
            <Dialog.Title className={styles.title}>
              {plan === LISTING_PLAN.BUNDLE
                ? `刊登＋${ACCELERATION_BUNDLE_ITEM_NAME}`
                : "付款上架"}{" "}
              NT${planAmount(plan).toLocaleString()}
            </Dialog.Title>
            <p className={styles.lead}>用手機相機掃描，在手機上完成付款</p>
            {qrImage ? (
              // eslint-disable-next-line @next/next/no-img-element -- a data: URL, nothing for next/image to optimize
              <img src={qrImage} alt="付款 QR code" className={styles.qr} />
            ) : (
              <div className={styles.qrPlaceholder}>產生 QR code 中…</div>
            )}
            <p className={styles.or}>或</p>
            <a href={`/pay/${paymentId}`} className={styles.payHere}>
              在這台電腦付款
            </a>
            <p className={styles.fine}>
              付款由綠界科技 ECPay 處理，可用信用卡、ATM、超商代碼等方式付款。
            </p>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}
