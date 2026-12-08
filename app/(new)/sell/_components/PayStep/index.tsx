"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import Image from "next/image";
import { cn } from "@/lib/utils";
import PlanChoice from "@/components/refactored/PlanChoice";
import PayListingFeeButton from "@/app/(new)/_components/PayListingFeeButton";
import StoreImageUpload from "../StoreImageUpload";
import {
  ACCELERATION_BUNDLE_DAYS,
  LISTING_FEE_AMOUNT,
  LISTING_PLAN,
  planAmount,
} from "@/constant/payment";
import { STORE_CATEGORIES } from "@/constant/storeType";
import { EQUIPMENT_LABEL } from "@/constant/storeEquipment";
import type { StoreFields } from "@/components/storeForm/formTypes";
import type {
  EquipmentStatus,
  ListingInsights,
  ListingPlan,
  MatchedBuyerSummary,
} from "@/types";
import { formatPriceDisplay } from "@/utils/store";
import { rentWhileWaiting } from "@/utils/payment";
import styles from "./PayStep.module.css";

const money = (amount: number) => `NT$${amount.toLocaleString()}`;
const SAMPLE_LETTERS = ["A", "B", "C"];

// * /sell after the listing is saved: who is looking, what the listing will
// * look like, the two plans and the pay button. Replaces the old 上傳照片 ＋
// * 刊登費 card. `insights` is null while loading or on failure, which hides
// * the buyers block and the stats band.
export default function PayStep({
  storeId,
  store,
  insights,
}: {
  storeId: string;
  store: StoreFields;
  insights: ListingInsights | null;
}) {
  const [plan, setPlan] = useState<ListingPlan>(LISTING_PLAN.LISTING);
  const [photoUrls, setPhotoUrls] = useState<string[]>([]);
  const isBundle = plan === LISTING_PLAN.BUNDLE;
  const categoryLabel =
    STORE_CATEGORIES.find((category) => category.key === store.category)
      ?.label ?? "";
  const waiting = rentWhileWaiting(store.monthlyRent);
  const matchedBuyers = insights?.matchedBuyers;

  return (
    <div className={styles.payStep} data-pay-step>
      <header className={styles.header}>
        <p className={styles.kicker}>— 店面資料已送出 · 最後一步 —</p>
        <h1 className={styles.title}>
          刊登你的店，<strong>找到接手人</strong>
        </h1>
        <ul className={styles.promises}>
          <li>付款後 24 小時內審核上架</li>
          <li>一次付清，刊登到頂讓為止</li>
          <li>之後修改內容不另收費</li>
        </ul>
      </header>

      <section
        className={cn(
          styles.duo,
          !(matchedBuyers && matchedBuyers.count > 0) && styles.single,
        )}
      >
        {matchedBuyers && matchedBuyers.count > 0 && (
          <BuyersBlock
            matchedBuyers={matchedBuyers}
            tag="▸ 符合你的店的買家"
            lookingFor={`${store.city}・${categoryLabel}`}
            foot="依買家俱樂部登記的地區、店型和預算比對。上架後，他們就能在 Bezold 找到你的店。"
          />
        )}
        <div>
          <div className={styles.previewHead}>
            <h3>你的刊登會長這樣</h3>
            <span>
              {isBundle
                ? `加速包・置頂 ${ACCELERATION_BUNDLE_DAYS} 天`
                : "標準刊登"}
            </span>
          </div>
          <StorePreview
            store={store}
            photoUrl={photoUrls[0]}
            pinned={isBundle}
          />
          <p className={styles.previewNote}>
            刊登會出現在店家列表與搜尋結果。加購熱門加速包，會再置頂{" "}
            {ACCELERATION_BUNDLE_DAYS} 天並投放 Google 廣告。
          </p>
        </div>
      </section>

      {insights?.site && (
        <StatsBand
          heading="越來越多店主選擇 Bezold"
          stats={[
            { label: "累計刊登店面", value: insights.site.listings },
            { label: "買家俱樂部會員", value: insights.site.buyerClubMembers },
            { label: "店主回報已頂讓", value: insights.site.sold },
          ]}
          line="刊登費一次付清，成交不另抽成。"
          source="頂讓案例為店主自行回報"
        />
      )}

      <section className={styles.choose}>
        <div className={styles.chooseHead}>
          <h2>選擇上架方式</h2>
          <span>兩種都是一次付清，不會自動扣款</span>
        </div>

        {waiting && (
          <p className={styles.waiting}>
            <span className={styles.waitingLabel}>等待成本</span>
            <span>
              你的店每空一天，要付約
              <b>{`NT$ ${waiting.perDay.toLocaleString()}`}</b>
              租金。刊登費 {money(LISTING_FEE_AMOUNT)}，{waiting.comparison}。
            </span>
          </p>
        )}

        <PlanChoice value={plan} onChange={setPlan} />

        <div className={styles.photos}>
          <StoreImageUpload
            storeId={storeId}
            heading="上傳店面照片"
            headingBadge="選填"
            note="可以之後再補。第一張照片會當作刊登封面。"
            onUploadsChange={setPhotoUrls}
          />
        </div>

        <Checkout storeId={storeId} plan={plan} />
      </section>
    </div>
  );
}

function BuyersBlock({
  matchedBuyers,
  tag,
  lookingFor,
  foot,
}: {
  matchedBuyers: MatchedBuyerSummary;
  tag: string;
  lookingFor: string;
  foot: string;
}) {
  return (
    <div className={styles.buyers}>
      <p className={styles.buyersTag}>{tag}</p>
      <div className={styles.headline}>
        <span className={styles.count}>
          {matchedBuyers.count.toLocaleString()}
        </span>
        <span className={styles.what}>
          位買家正在找
          <br />
          {lookingFor}
        </span>
      </div>
      {/* * the endpoint sends rows only from 3 matches; fewer show the count */}
      {matchedBuyers.samples.length > 0 && (
        <ul className={styles.buyerRows}>
          {matchedBuyers.samples.map((sample, index) => (
            <li key={SAMPLE_LETTERS[index] ?? index}>
              <span>
                買家 {SAMPLE_LETTERS[index]} ・ 預算 {sample.budgetLabel}
              </span>
              <span>{sample.cityLabel}</span>
            </li>
          ))}
        </ul>
      )}
      <p className={styles.buyersFoot}>{foot}</p>
    </div>
  );
}

function StorePreview({
  store,
  photoUrl,
  pinned,
}: {
  store: StoreFields;
  photoUrl?: string;
  pinned: boolean;
}) {
  const place = [store.city, store.district, store.location]
    .filter(Boolean)
    .join(" · ");
  const facts = [
    store.areaPing && `${store.areaPing} 坪`,
    Number(store.monthlyRent) > 0 &&
      `租金 NT$ ${Number(store.monthlyRent).toLocaleString()} / 月`,
    store.equipment && EQUIPMENT_LABEL[store.equipment as EquipmentStatus],
  ]
    .filter(Boolean)
    .join(" · ");
  const hasPhoto = Boolean(photoUrl) && photoUrl !== "no-image";

  return (
    <div className={styles.storeCard}>
      <div className={styles.photo}>
        {pinned && <span className={styles.ribbon}>置頂</span>}
        {hasPhoto ? (
          <Image
            src={photoUrl as string}
            alt="店面照片"
            fill
            sizes="(max-width: 768px) 100vw, 520px"
            className={styles.photoImage}
          />
        ) : (
          <span>上傳的第一張照片會放在這裡</span>
        )}
      </div>
      <div className={styles.info}>
        <h4>{store.storeName}</h4>
        {place && <p className={styles.meta}>{place}</p>}
        {facts && <p className={styles.meta}>{facts}</p>}
        <div className={styles.priceRow}>
          <b>
            {formatPriceDisplay(
              Number(store.price) || 0,
              store.priceNegotiable,
            )}
          </b>
          <span>查看 →</span>
        </div>
      </div>
    </div>
  );
}

function StatsBand({
  heading,
  stats,
  line,
  source,
}: {
  heading: string;
  stats: { label: string; value: number }[];
  line: ReactNode;
  source: string;
}) {
  const today = new Date().toLocaleDateString("zh-TW");
  return (
    <section className={styles.stats}>
      <h3>{heading}</h3>
      <div className={styles.statsRow}>
        {stats.map(({ label, value }) => (
          <div key={label} className={styles.stat}>
            <span className={styles.statValue}>{value.toLocaleString()}</span>
            <span className={styles.statLabel}>{label}</span>
          </div>
        ))}
      </div>
      <p className={styles.statsLine}>{line}</p>
      <p className={styles.statsSource}>
        統計至 {today} · {source}
      </p>
    </section>
  );
}

function Checkout({
  storeId,
  plan,
  blocker,
}: {
  storeId: string;
  plan: ListingPlan;
  /** Shown under the pay button, which stays disabled while it is set. */
  blocker?: string;
}) {
  return (
    <div className={styles.checkout}>
      <div className={styles.later}>
        <span>還沒準備好？資料已經存好了。</span>
        {blocker ? (
          <span className={styles.laterLinkDisabled} aria-disabled="true">
            稍後再付款，先到我的刊登 →
          </span>
        ) : (
          <Link href="/my-listings" className={styles.laterLink}>
            稍後再付款，先到我的刊登 →
          </Link>
        )}
        <span>尚未付款的刊登不會公開，買家看不到。</span>
      </div>
      <div className={styles.payColumn}>
        <PayListingFeeButton
          storeId={storeId}
          plan={plan}
          size="large"
          disabled={Boolean(blocker)}
          label={
            <>
              透過綠界 立即付款 <b>{money(planAmount(plan))}</b> →
            </>
          }
        />
        {blocker && <p className={styles.blocker}>{blocker}</p>}
        <p className={styles.trust}>
          🔒 由綠界科技 ECPay 處理付款，Bezold 不會看到你的卡號或帳戶資料
        </p>
      </div>
    </div>
  );
}
