"use client";

import { useEffect, useRef } from "react";
import NextLink from "next/link";
import { ExternalLink, Phone, Mail, Lock } from "lucide-react";
import { useAtomValue, useSetAtom } from "jotai";
import Button from "@/components/refactored/Button";
import LineIcon from "@/components/icon/LineIcon";
import ThreadsIcon from "@/components/icon/ThreadsIcon";
import { cn } from "@/lib/utils";
import { trackEvent } from "@/firebase/client";
import { verifyEmailHref } from "@/lib/auth/verification";
import {
  buyerClubOpenAtom,
  buyerClubSourceAtom,
  type BuyerClubSource,
} from "@/atoms/BuyerClubAtom";
import { useSellerContact } from "@/hooks/useSellerContact";
import { SELLER_CONTACT_EVENTS } from "@/constant/storeAnalytics";
import type { SellerContact, SellerContactChannel } from "@/types";
import styles from "./SellerContactGate.module.css";

const EXAMPLE_TITLE = "這是示範頁面，非真實物件";

// What the blurred lines show while locked. Deliberately fixed — the locked
// state never reflects which channels the seller actually filled in (some fill
// none), so the card looks the same for every listing until unlocked.
const LOCKED_PLACEHOLDER: SellerContact = {
  phone: "0900-000-000",
  lineId: "bezold_user",
  threadsId: "bezold_user",
  email: "seller@example.com",
};

interface GateProps {
  storeId: string;
  /** Contact from the store payload: blank on real listings (see
   *  omitSellerContact), fictional on the example listing. */
  initialContact: SellerContact;
  /** The example listing is fictional data, so it is never gated. */
  isExample?: boolean;
}

// Opens the buyer club popup and records which lock was clicked. A popup that
// is already open (today's auto-open) is left alone — re-opening it would
// double-fire the impression and restart the animation.
function useBuyerClubOpener(storeId: string) {
  const open = useAtomValue(buyerClubOpenAtom);
  const setOpen = useSetAtom(buyerClubOpenAtom);
  const setSource = useSetAtom(buyerClubSourceAtom);

  return (source: BuyerClubSource) => {
    trackEvent("contact_gate_click", { store_id: storeId, trigger: source });
    if (open) return;
    setSource(source);
    setOpen(true);
  };
}

/**
 * The seller's phone / LINE / email inside the price card's seller row.
 * Logged out: fixed blurred placeholders behind a lock that opens the buyer
 * club popup. Signed in: the real values, fetched once the token resolves —
 * which may be none at all.
 */
export function SellerContactLines({
  storeId,
  initialContact,
  isExample,
}: GateProps) {
  const { status, contact, justUnlocked } = useSellerContact({
    storeId,
    initialContact,
    isExample,
  });
  const openBuyerClub = useBuyerClubOpener(storeId);
  const viewTracked = useRef(false);

  useEffect(() => {
    if (status !== "locked" || viewTracked.current) return;
    viewTracked.current = true;
    trackEvent("contact_gate_view", { store_id: storeId });
  }, [status, storeId]);

  if (status === "loading") {
    return (
      <div className={cn(styles.slot, styles.slotLocked)} aria-busy="true">
        <span className={cn(styles.skeleton, styles.skeletonWide)} />
        <span className={cn(styles.skeleton, styles.skeletonNarrow)} />
        <span className={styles.skeleton} />
      </div>
    );
  }

  if (status === "error") {
    return (
      <div className={styles.slot}>
        <p className={styles.error}>聯絡方式載入失敗，請重新整理頁面。</p>
      </div>
    );
  }

  // Logged out → the lock opens the buyer club popup. Signed in but not yet
  // verified → it leads to /verify-email, which returns here once verified.
  if (status === "locked" || status === "unverified") {
    return (
      <div className={cn(styles.slot, styles.slotLocked)}>
        {/* Placeholders carry no information — keep them from screen readers. */}
        <div className={cn(styles.lines, styles.blurred)} aria-hidden="true">
          <ContactLine icon={phoneIcon} value={LOCKED_PLACEHOLDER.phone} />
          <ContactLine icon={lineIcon} value={LOCKED_PLACEHOLDER.lineId} />
          <ContactLine icon={mailIcon} value={LOCKED_PLACEHOLDER.email} />
        </div>
        {status === "locked" ? (
          <button
            type="button"
            className={styles.lockTag}
            onClick={() => openBuyerClub("contact_gate_blur")}
          >
            <Lock size={12} strokeWidth={2.5} />
            免費加入會員後顯示
          </button>
        ) : (
          <NextLink
            href={verifyEmailHref(`/store/${storeId}`)}
            className={styles.lockTag}
          >
            <Mail size={12} strokeWidth={2.5} />
            驗證信箱後顯示
          </NextLink>
        )}
      </div>
    );
  }

  const hasAnyContact = Boolean(
    contact.phone || contact.lineId || contact.threadsId || contact.email,
  );

  return (
    <div className={styles.slot}>
      <div className={cn(styles.lines, justUnlocked && styles.unblur)}>
        {contact.phone && (
          <ContactLine icon={phoneIcon} value={contact.phone} />
        )}
        {contact.lineId && (
          <ContactLine icon={lineIcon} value={contact.lineId} />
        )}
        {contact.threadsId && (
          <ContactLine icon={threadsIcon} value={`@${contact.threadsId}`} />
        )}
        {contact.email && <ContactLine icon={mailIcon} value={contact.email} />}
        {!hasAnyContact && <p className={styles.empty}>賣家尚未提供聯絡方式</p>}
      </div>
    </div>
  );
}

/**
 * The price card's contact CTAs. Locked they open the buyer club popup;
 * unlocked they are the real tel: / LINE / Threads links, plus a digital
 * asset's own link (physical stores never have one).
 */
export function SellerContactCta({
  storeId,
  initialContact,
  isExample,
}: GateProps) {
  const { status, contact, justUnlocked } = useSellerContact({
    storeId,
    initialContact,
    isExample,
  });
  const openBuyerClub = useBuyerClubOpener(storeId);
  // Unlocked taps = a signed-in member actually reaching out to the seller.
  const trackSellerContact = (channel: SellerContactChannel) =>
    trackEvent(SELLER_CONTACT_EVENTS[channel], { store_id: storeId });

  if (status === "loading") {
    return (
      <div className={styles.cta} aria-busy="true">
        <span className={cn(styles.skeleton, styles.skeletonBtn)} />
        <span className={cn(styles.skeleton, styles.skeletonBtn)} />
      </div>
    );
  }

  // The contact lines already explain the failure — don't repeat it here.
  if (status === "error") return null;

  // Signed in but unverified: same locked buttons, leading to /verify-email.
  if (status === "unverified") {
    const href = verifyEmailHref(`/store/${storeId}`);
    return (
      <div className={styles.cta}>
        <NextLink href={href} className={styles.ctaLink}>
          <Button className={styles.btn}>
            <Lock size={15} strokeWidth={2.5} />
            撥打賣家電話
          </Button>
        </NextLink>
        <NextLink href={href} className={styles.ctaLink}>
          <Button variant="sage" className={styles.btn}>
            <Lock size={15} strokeWidth={2.5} />加 LINE 聯繫
          </Button>
        </NextLink>
      </div>
    );
  }

  // Both locked CTAs always show — like the lines above, the locked state
  // doesn't reveal which channels the seller offers.
  if (status === "locked") {
    return (
      <div className={styles.cta}>
        <Button
          className={styles.btn}
          onClick={() => openBuyerClub("contact_gate_cta_phone")}
        >
          <Lock size={15} strokeWidth={2.5} />
          撥打賣家電話
        </Button>
        <Button
          variant="sage"
          className={styles.btn}
          onClick={() => openBuyerClub("contact_gate_cta_line")}
        >
          <Lock size={15} strokeWidth={2.5} />加 LINE 聯繫
        </Button>
      </div>
    );
  }

  return (
    <>
      <div className={styles.cta}>
        {contact.phone &&
          (isExample ? (
            <span title={EXAMPLE_TITLE} className={styles.ctaLink}>
              <Button className={styles.btn} disabled>
                <Phone size={15} strokeWidth={2.5} />
                撥打賣家電話
              </Button>
            </span>
          ) : (
            <a
              href={`tel:${contact.phone}`}
              className={styles.ctaLink}
              onClick={() => trackSellerContact("phone")}
            >
              <Button className={styles.btn}>
                <Phone size={15} strokeWidth={2.5} />
                撥打賣家電話
              </Button>
            </a>
          ))}
        {contact.lineId &&
          (isExample ? (
            <span title={EXAMPLE_TITLE} className={styles.ctaLink}>
              <Button variant="sage" className={styles.btn} disabled>
                <LineIcon style={{ fontSize: 17 }} />加 LINE 聯繫
              </Button>
            </span>
          ) : (
            <a
              href={`https://line.me/ti/p/~${contact.lineId}`}
              target="_blank"
              rel="noopener noreferrer"
              className={styles.ctaLink}
              onClick={() => trackSellerContact("line")}
            >
              <Button variant="sage" className={styles.btn}>
                <LineIcon style={{ fontSize: 17 }} />加 LINE 聯繫
              </Button>
            </a>
          ))}
        {contact.threadsId &&
          (isExample ? (
            <span
              title={EXAMPLE_TITLE}
              className={cn(styles.ctaLink, styles.ctaLinkFull)}
            >
              <Button variant="ink" className={styles.btn} disabled>
                <ThreadsIcon style={{ fontSize: 17 }} />到 Threads 私訊賣家
              </Button>
            </span>
          ) : (
            <a
              href={`https://www.threads.com/@${contact.threadsId}`}
              target="_blank"
              rel="noopener noreferrer"
              className={cn(styles.ctaLink, styles.ctaLinkFull)}
              onClick={() => trackSellerContact("threads")}
            >
              <Button variant="ink" className={styles.btn}>
                <ThreadsIcon style={{ fontSize: 17 }} />到 Threads 私訊賣家
              </Button>
            </a>
          ))}
        {contact.assetUrl && (
          <a
            href={contact.assetUrl}
            target="_blank"
            rel="noopener noreferrer nofollow"
            className={cn(styles.ctaLink, styles.ctaLinkFull)}
            onClick={() =>
              trackEvent("asset_link_click", { store_id: storeId })
            }
          >
            <Button variant="ghost" className={styles.btn}>
              <ExternalLink size={15} strokeWidth={2.5} />
              查看資產連結
            </Button>
          </a>
        )}
      </div>
      {justUnlocked && (
        <p className={styles.welcome}>✓ 已加入買家俱樂部 — 聯絡方式已解鎖</p>
      )}
    </>
  );
}

// * lucide glyphs for generic channels, official brand marks for LINE / Threads.
const phoneIcon = <Phone size={12} strokeWidth={2} />;
const mailIcon = <Mail size={12} strokeWidth={2} />;
const lineIcon = <LineIcon style={{ fontSize: 16 }} />;
const threadsIcon = <ThreadsIcon style={{ fontSize: 16 }} />;

function ContactLine({
  icon,
  value,
}: {
  icon: React.ReactNode;
  value: string;
}) {
  return (
    <span>
      {icon}
      {value}
    </span>
  );
}
