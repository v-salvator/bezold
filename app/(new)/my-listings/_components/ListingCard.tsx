"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import NextLink from "next/link";
import { ref, getDownloadURL } from "firebase/storage";
import { storage, trackEvent } from "@/firebase/client";
import { updateStoreStatus } from "@/firebase/clientUtils";
import { cn } from "@/lib/utils";
import { type ListingPlan, type Store, STORE_STATUS } from "@/types";
import { STORE_CATEGORIES } from "@/constant/storeType";
import { ACCELERATION_PLANS } from "@/constant/acceleration";
import {
  ACCELERATION_BUNDLE_DAYS,
  ACCELERATION_LIST_PRICE,
  LISTING_PLAN,
  planAmount,
} from "@/constant/payment";
import { isDigitalAsset, toCard } from "@/utils/store";
import {
  ACCELERATION_STATE,
  LISTING_FEE_STATE,
  type ListingFeeState,
  accelerationWindow,
  listingFeeState,
  paymentTypeLabel,
} from "@/utils/payment";
import {
  type CompletenessItem,
  listingCompleteness,
} from "@/utils/listingCompleteness";
import PlanChoice from "@/components/refactored/PlanChoice";
import PayListingFeeButton from "@/app/(new)/_components/PayListingFeeButton";
import StatusBadge from "./StatusBadge";
import SoldFeedbackDialog from "./SoldFeedbackDialog";
import styles from "./ListingCard.module.css";

const DAY_MS = 24 * 60 * 60 * 1000;
const STEP_LABELS = ["送出刊登", "付款", "審核", "上架"];

const money = (amount: number) => `NT$${amount.toLocaleString()}`;
const formatDay = (date: Date) => date.toLocaleDateString("zh-TW");

function formatAgo(date: Date): string {
  const diffDays = Math.floor((Date.now() - date.getTime()) / DAY_MS);
  if (diffDays === 0) return "今天";
  if (diffDays === 1) return "昨天";
  if (diffDays < 30) return `${diffDays} 天前`;
  const diffMonths = Math.floor(diffDays / 30);
  if (diffMonths < 12) return `${diffMonths} 個月前`;
  return `${Math.floor(diffMonths / 12)} 年前`;
}

// * how the card reads, from the listing's status and its 刊登費
type CardStage = "unpaid" | "review" | "rejected" | "live" | "sold" | "draft";

const cardStage = (status: string, feeState: ListingFeeState): CardStage => {
  const feeOwed =
    feeState === LISTING_FEE_STATE.UNPAID ||
    feeState === LISTING_FEE_STATE.AWAITING_PAYMENT;
  if (status === STORE_STATUS.SOLD) return "sold";
  if (status === STORE_STATUS.DRAFT) return "draft";
  if (status === STORE_STATUS.APPROVED) return "live";
  if (feeOwed) return "unpaid";
  if (status === STORE_STATUS.REJECTED) return "rejected";
  return "review";
};

const CHECKLIST_NOTE: Partial<Record<CardStage, string>> = {
  unpaid: "資料越完整，買家越敢主動聯絡。修改刊登不另收費。",
  review: "現在補上，會和這次審核一起看，不用多等。",
  rejected: "資料越完整，買家越敢主動聯絡。修改刊登不另收費。",
  // * editing a live listing sends it back to review
  live: "資料越完整，買家越敢主動聯絡。修改刊登不另收費，送出後約 24 小時內重新審核上架。",
};

// * /my-listings: one listing — what state it is in, what is still missing
// * and the next thing to do (pay, wait for review, or 加速)
export default function ListingCard({ store }: { store: Store }) {
  const rawPath = store.images?.[0] ?? null;
  const [coverImage, setCoverImage] = useState<string | null>(
    rawPath?.startsWith("http") ? rawPath : null,
  );

  useEffect(() => {
    if (!rawPath || rawPath.startsWith("http")) return;
    getDownloadURL(ref(storage, rawPath))
      .then(setCoverImage)
      .catch(() => {});
  }, [rawPath]);

  const isDigital = isDigitalAsset(store);
  const card = toCard(store);
  const categoryLabel =
    STORE_CATEGORIES.find((category) => category.key === store.category)
      ?.label ?? "";
  // * digital: the type labels stand in for city · district · category
  const meta = isDigital
    ? (card.location ?? "")
    : [store.city, store.district, categoryLabel].filter(Boolean).join(" · ");
  const thumbLabel = isDigital ? "照片" : "店面照";

  const [status, setStatus] = useState(store.status ?? STORE_STATUS.PENDING);
  const [confirmingSold, setConfirmingSold] = useState(false);
  const [markingSold, setMarkingSold] = useState(false);
  const [soldError, setSoldError] = useState(false);
  // * 頂讓回饋 dialog, opened right after marking the listing sold
  const [feedbackOpen, setFeedbackOpen] = useState(false);

  const feeState = listingFeeState(store);
  const stage = cardStage(status, feeState);
  // * sellers may edit pending/approved listings and resubmit rejected ones;
  // * sold listings are final and drafts are with an admin
  const canEdit =
    status === STORE_STATUS.PENDING ||
    status === STORE_STATUS.APPROVED ||
    status === STORE_STATUS.REJECTED;
  const editHref = `/my-listings/edit/${store.id}`;

  const completeness = listingCompleteness(store);
  const showChecklist =
    canEdit && completeness.items.some((item) => !item.done);
  const actionPanel = (() => {
    if (stage === "unpaid")
      return (
        <PayPanel
          storeId={store.id}
          isDigital={isDigital}
          awaiting={feeState === LISTING_FEE_STATE.AWAITING_PAYMENT}
        />
      );
    if (stage === "review")
      return <ReviewPanel store={store} feeState={feeState} />;
    if (stage === "live")
      return (
        <LivePanel store={store} feeState={feeState} isDigital={isDigital} />
      );
    return null;
  })();

  const openConfirm = () => {
    setSoldError(false);
    setConfirmingSold(true);
  };

  const cancelConfirm = () => {
    setSoldError(false);
    setConfirmingSold(false);
  };

  const handleMarkSold = async () => {
    setMarkingSold(true);
    setSoldError(false);
    try {
      await updateStoreStatus(store.id, STORE_STATUS.SOLD);
      setStatus(STORE_STATUS.SOLD);
      setConfirmingSold(false);
      setFeedbackOpen(true);
    } catch {
      // * surface the failure so the seller knows to retry, not assume success
      setSoldError(true);
    } finally {
      setMarkingSold(false);
    }
  };

  const headExtra =
    stage === "live" ? (
      <LiveDays approvedTime={store.approvedTime} />
    ) : stage === "unpaid" || stage === "review" ? (
      <Steps
        doneCount={stage === "unpaid" ? 1 : 2}
        hint={
          stage === "unpaid"
            ? "付款後，我們會在 24 小時內審核上架。"
            : "審核通過會寄信通知你，通常在 24 小時內。"
        }
      />
    ) : null;

  return (
    <article className={styles.card}>
      <div className={styles.head}>
        <div className={styles.headTop}>
          <div className={styles.thumb}>
            {coverImage ? (
              <Image
                src={coverImage}
                fill
                sizes="140px"
                alt={thumbLabel}
                className={styles.img}
              />
            ) : (
              <span className={styles.thumbPlaceholder}>尚無照片</span>
            )}
            {!coverImage && canEdit && (
              <NextLink href={`${editHref}#images`} className={styles.thumbAdd}>
                ＋ 加照片
              </NextLink>
            )}
          </div>
          <div className={styles.headBody}>
            <div className={styles.titleRow}>
              <h2 className={styles.name}>{store.storeName}</h2>
              <StatusBadge status={status} unpaid={stage === "unpaid"} />
            </div>
            {meta && <p className={styles.meta}>{meta}</p>}
            <p className={styles.price}>{card.price}</p>
            <div className={styles.headExtraWide}>{headExtra}</div>
          </div>
        </div>
        <div className={styles.headExtraNarrow}>{headExtra}</div>
      </div>

      {(showChecklist || actionPanel) && (
        <div
          className={cn(
            styles.panels,
            !(showChecklist && actionPanel) && styles.single,
          )}
        >
          {showChecklist && (
            <ChecklistPanel
              items={completeness.items}
              percent={completeness.percent}
              editHref={editHref}
              title={
                stage === "live"
                  ? "把資料補齊，買家更快詢問"
                  : "上架前，先把資料補齊"
              }
              note={CHECKLIST_NOTE[stage]}
            />
          )}
          {actionPanel}
        </div>
      )}

      <div className={styles.foot}>
        {stage === "live" ? (
          <>
            <LiveLinks storeId={store.id} editHref={editHref} />
            {confirmingSold ? (
              <div className={styles.confirm}>
                <span
                  className={cn(
                    styles.confirmText,
                    soldError && styles.confirmError,
                  )}
                >
                  {soldError ? "更新失敗，請重試" : "確認已頂讓？"}
                </span>
                <button
                  type="button"
                  className={styles.confirmYes}
                  onClick={handleMarkSold}
                  disabled={markingSold}
                >
                  {markingSold ? "處理中…" : soldError ? "重試" : "確認"}
                </button>
                <button
                  type="button"
                  className={styles.confirmNo}
                  onClick={cancelConfirm}
                  disabled={markingSold}
                >
                  取消
                </button>
              </div>
            ) : (
              <button
                type="button"
                className={styles.soldButton}
                onClick={openConfirm}
              >
                已經頂出去了？告訴我們
              </button>
            )}
          </>
        ) : (
          <>
            <div className={styles.footLinks}>
              {canEdit && (
                <NextLink href={editHref} className={styles.footLink}>
                  編輯刊登
                </NextLink>
              )}
            </div>
            <span className={styles.footMeta}>
              {formatAgo(store.createTime)}送出
            </span>
          </>
        )}
      </div>

      <SoldFeedbackDialog
        open={feedbackOpen}
        storeId={store.id}
        storeName={store.storeName}
        listedPriceLabel={card.price}
        listedPriceWan={store.price > 0 ? store.price / 10_000 : null}
        onClose={() => setFeedbackOpen(false)}
      />
    </article>
  );
}

function Steps({ doneCount, hint }: { doneCount: number; hint: string }) {
  return (
    <div className={styles.stepsWrap}>
      <ol className={styles.steps}>
        {STEP_LABELS.map((label, index) => (
          <li
            key={label}
            className={cn(
              styles.step,
              index < doneCount && styles.stepDone,
              index === doneCount && styles.stepCurrent,
            )}
          >
            <span className={styles.dot}>
              {index < doneCount ? "✓" : index + 1}
            </span>
            {label}
          </li>
        ))}
      </ol>
      <p className={styles.stepHint}>{hint}</p>
    </div>
  );
}

function LiveDays({ approvedTime }: { approvedTime?: Date }) {
  // * listings approved before approvedTime existed have no day count
  if (!approvedTime) return null;
  const days = Math.max(
    1,
    Math.floor((Date.now() - approvedTime.getTime()) / DAY_MS) + 1,
  );
  return (
    <p className={styles.liveDays}>
      上架<b>{days}</b>天
    </p>
  );
}

function ChecklistPanel({
  items,
  percent,
  editHref,
  title,
  note,
}: {
  items: CompletenessItem[];
  percent: number;
  editHref: string;
  title: string;
  note?: string;
}) {
  const doneLabels = items
    .filter((item) => item.done)
    .map((item) => item.shortLabel);
  return (
    <div className={styles.panel}>
      <div className={styles.panelHead}>
        <h3 className={styles.panelTitle}>{title}</h3>
        <span className={styles.score}>
          刊登完整度 <b>{percent}%</b>
        </span>
      </div>
      <div
        className={styles.meter}
        role="meter"
        aria-label="刊登完整度"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
      >
        <span style={{ width: `${percent}%` }} />
      </div>
      <ul className={styles.todo}>
        {items
          .filter((item) => !item.done)
          .map((item) => (
            <li key={item.key}>
              <NextLink
                href={`${editHref}#${item.anchor}`}
                className={styles.todoItem}
              >
                <span>
                  {item.label}
                  {item.progress && (
                    <span className={styles.todoNow}>{item.progress}</span>
                  )}
                  <span className={styles.todoWhy}>{item.why}</span>
                </span>
                <span className={styles.todoGo}>補上 →</span>
              </NextLink>
            </li>
          ))}
      </ul>
      {doneLabels.length > 0 && (
        <p className={styles.doneList}>✓ 已完成：{doneLabels.join("、")}</p>
      )}
      {note && <p className={styles.panelNote}>{note}</p>}
    </div>
  );
}

function PayPanel({
  storeId,
  isDigital,
  awaiting,
}: {
  storeId: string;
  isDigital: boolean;
  awaiting: boolean;
}) {
  const [plan, setPlan] = useState<ListingPlan>(LISTING_PLAN.LISTING);
  return (
    <div className={cn(styles.panel, styles.tinted, styles.blocking)}>
      <div className={styles.panelHead}>
        <h3 className={styles.panelTitle}>完成付款，就能上架</h3>
      </div>
      <PlanChoice
        value={plan}
        onChange={setPlan}
        audience={isDigital ? "digital" : "store"}
        compact
        name={`listing-plan-${storeId}`}
      />
      <div className={styles.payAction}>
        <PayListingFeeButton
          storeId={storeId}
          plan={plan}
          size="large"
          label={
            <>
              透過綠界 立即付款 <b>{money(planAmount(plan))}</b> →
            </>
          }
        />
        <p className={styles.trust}>
          🔒 由綠界科技 ECPay 處理付款，Bezold 不會看到你的卡號或帳戶資料
        </p>
      </div>
      {awaiting && (
        <p className={styles.panelNote}>
          已取得 ATM
          或超商繳費資訊的話，繳費後約數分鐘內會自動更新；也可以改用其他方式付款。
        </p>
      )}
      <p className={styles.panelNote}>尚未付款的刊登不會公開，買家看不到。</p>
    </div>
  );
}

function ReviewPanel({
  store,
  feeState,
}: {
  store: Store;
  feeState: ListingFeeState;
}) {
  const fee = store.listingFee;
  const paid = feeState === LISTING_FEE_STATE.PAID;
  const paidDetails = [
    fee?.paidAt && formatDay(fee.paidAt),
    fee?.paymentType && paymentTypeLabel(fee.paymentType),
  ].filter(Boolean);
  return (
    <div className={cn(styles.panel, styles.tinted)}>
      <div className={styles.panelHead}>
        <h3 className={styles.panelTitle}>
          {paid ? "已收到付款" : "免付刊登費"}
        </h3>
      </div>
      <div className={cn(styles.payBox, styles.calm)}>
        <p className={styles.paidLine}>
          {paid
            ? `✓ ${fee?.plan === LISTING_PLAN.BUNDLE ? "刊登費＋熱門加速包" : "刊登費"} ${money(planAmount(fee?.plan))} 已付款`
            : "✓ 這筆刊登不用付刊登費"}
        </p>
        {paid && paidDetails.length > 0 && (
          <p className={styles.payBoxNote}>{paidDetails.join(" · ")}</p>
        )}
      </div>
      <p className={styles.panelNote}>
        審核中：我們會確認刊登內容，通常 24 小時內上架，通過後寄信通知你。
      </p>
    </div>
  );
}

const hotPlan = ACCELERATION_PLANS.find((plan) => plan.id === "hot");
const hotRow = (icon: string) =>
  hotPlan?.rows.find((row) => row.icon === icon)?.text ?? "";

function LivePanel({
  store,
  feeState,
  isDigital,
}: {
  store: Store;
  feeState: ListingFeeState;
  isDigital: boolean;
}) {
  const feeNote =
    feeState === LISTING_FEE_STATE.PAID
      ? "刊登費已付款 · 刊登到頂讓為止"
      : feeState === LISTING_FEE_STATE.WAIVED
        ? "免付刊登費 · 刊登到頂讓為止"
        : "刊登到頂讓為止";

  if (store.acceleration) {
    const period = accelerationWindow({
      approvedTime: store.approvedTime,
      paidAt: store.acceleration.paidAt,
    });
    const statusText =
      period.state === ACCELERATION_STATE.RUNNING
        ? `剩 ${period.daysLeft} 天`
        : period.state === ACCELERATION_STATE.ENDED
          ? "已結束"
          : "待上架";
    return (
      <div className={cn(styles.panel, styles.tinted)}>
        <div className={styles.panelHead}>
          <h3 className={styles.panelTitle}>熱門加速包</h3>
        </div>
        <div className={cn(styles.payBox, styles.calm)}>
          <p className={styles.paidLine}>熱門加速包 · {statusText}</p>
          {period.startsAt && period.endsAt && (
            <p className={styles.payBoxNote}>
              {formatDay(period.startsAt)} – {formatDay(period.endsAt)}
            </p>
          )}
        </div>
        <p className={styles.panelNote}>
          {period.state === ACCELERATION_STATE.ENDED
            ? "加速期間已結束。想再加速，可以到加速方案頁看看。"
            : `跟刊登一起購買，從上架那天起算 ${ACCELERATION_BUNDLE_DAYS} 天。`}
        </p>
      </div>
    );
  }

  const points = [hotRow("period"), ...(isDigital ? [] : [hotRow("views")])]
    .concat(hotPlan?.features.slice(0, 1) ?? [])
    .filter(Boolean);
  return (
    <div className={cn(styles.panel, styles.tinted)}>
      <div className={styles.panelHead}>
        <h3 className={styles.panelTitle}>想更快被買家看見？</h3>
      </div>
      <div className={cn(styles.payBox, styles.calm, styles.boost)}>
        <div>
          <div className={styles.payTop}>
            <p className={styles.payName}>{hotPlan?.name ?? "熱門加速包"}</p>
            <span className={styles.boostAmount}>
              {`NT$ ${ACCELERATION_LIST_PRICE.toLocaleString()}`}
            </span>
          </div>
          <ul className={styles.payPoints}>
            {points.map((point) => (
              <li key={point}>{point}</li>
            ))}
          </ul>
        </div>
        <NextLink
          href="/acceleration"
          className={styles.secondaryButton}
          onClick={() =>
            trackEvent("acceleration_cta_click", { plan: "listing_card" })
          }
        >
          了解加速方案 →
        </NextLink>
      </div>
      <p className={styles.panelNote}>{feeNote}</p>
    </div>
  );
}

function LiveLinks({
  storeId,
  editHref,
}: {
  storeId: string;
  editHref: string;
}) {
  const [copied, setCopied] = useState(false);
  const publicUrl = () => `${window.location.origin}/store/${storeId}`;

  const shareToLine = () => {
    window.open(
      `https://social-plugins.line.me/lineit/share?url=${encodeURIComponent(publicUrl())}`,
      "_blank",
      "noopener,noreferrer",
    );
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(publicUrl());
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // * no clipboard access: the 查看刊登 link still works
    }
  };

  return (
    <div className={styles.footLinks}>
      <NextLink href={editHref} className={styles.footLink}>
        編輯
      </NextLink>
      <button type="button" className={styles.footLink} onClick={shareToLine}>
        分享到 LINE
      </button>
      <button type="button" className={styles.footLink} onClick={copyLink}>
        {copied ? "已複製 ✓" : "複製連結"}
      </button>
      <NextLink href={`/store/${storeId}`} className={styles.footLink}>
        查看刊登
      </NextLink>
    </div>
  );
}
