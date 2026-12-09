"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import Image from "next/image";
import { cn } from "@/lib/utils";
import PlanChoice from "@/components/refactored/PlanChoice";
import PayListingFeeButton from "@/app/(new)/_components/PayListingFeeButton";
import StoreImageUpload from "../StoreImageUpload";
import VerificationImageUpload from "@/components/storeForm/VerificationImageUpload";
import {
  ACCELERATION_BUNDLE_DAYS,
  LISTING_FEE_AMOUNT,
  LISTING_PLAN,
  planAmount,
} from "@/constant/payment";
import { STORE_CATEGORIES } from "@/constant/storeType";
import { EQUIPMENT_LABEL } from "@/constant/storeEquipment";
import { DIGITAL_ASSET_TYPE_LABEL } from "@/constant/digitalAsset";
import type { StoreFields } from "@/components/storeForm/formTypes";
import type {
  EquipmentStatus,
  ListingInsights,
  ListingPlan,
  MatchedBuyerSummary,
} from "@/types";
import {
  formatPrice,
  formatPriceDisplay,
  formatPriceRange,
  isDigitalAsset,
} from "@/utils/store";
import { rentWhileWaiting } from "@/utils/payment";
import styles from "./PayStep.module.css";

const money = (amount: number) => `NT$${amount.toLocaleString()}`;
const SAMPLE_LETTERS = ["A", "B", "C"];

// * the wording that differs between a store and a digital asset
const COPY = {
  physical: {
    kicker: "— 店面資料已送出 · 最後一步 —",
    title: "刊登你的店，",
    promises: [
      "付款後 24 小時內審核上架",
      "一次付清，刊登到頂讓為止",
      "之後修改內容不另收費",
    ],
    buyersTag: "▸ 符合你的店的買家",
    buyersFoot:
      "依買家俱樂部登記的地區、店型和預算比對。上架後，他們就能在 Bezold 找到你的店。",
    previewNote: `刊登會出現在店家列表與搜尋結果。加購熱門加速包，會再置頂 ${ACCELERATION_BUNDLE_DAYS} 天並投放 Google 廣告。`,
    statsHeading: "越來越多店主選擇 Bezold",
    statsLabels: ["累計刊登店面", "買家俱樂部會員", "店主回報已頂讓"],
    statsSource: "頂讓案例為店主自行回報",
  },
  digital: {
    kicker: "— 資產資料已送出 · 最後一步 —",
    title: "刊登你的數位資產，",
    promises: [
      "匿名刊登，不公開你的身分",
      "付款後 24 小時內審核上架",
      "一次付清，刊登到頂讓為止",
    ],
    buyersTag: "▸ 正在找數位資產的買家",
    buyersFoot:
      "依買家俱樂部登記的類別和預算比對。上架後，他們就能在 Bezold 看到你的資產概要，付解鎖費後才拿得到細節。",
    previewNote:
      "公開頁只顯示概要。你上傳的照片和截圖不會公開，潛在買家付賣家資料解鎖費後，Bezold 才會提供截圖、資產連結和你的聯絡方式。",
    statsHeading: "越來越多賣家選擇 Bezold",
    statsLabels: ["累計刊登案件", "買家俱樂部會員", "賣家回報已頂讓"],
    statsSource: "頂讓案例為賣家自行回報",
  },
};

const SCREENSHOT_BLOCKER = "↑ 先上傳至少 1 張營收與數據截圖";

// * /sell after the listing is saved: who is looking, what the listing will
// * look like, the two plans and the pay button. Replaces the old 上傳照片 ＋
// * 刊登費 card. `insights` is null while loading or on failure, which hides
// * the buyers block and the stats band. A digital asset must upload a
// * revenue screenshot before it can pay or leave.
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
  const [screenshotCount, setScreenshotCount] = useState(0);
  const isDigital = isDigitalAsset(store);
  const copy = isDigital ? COPY.digital : COPY.physical;
  const isBundle = plan === LISTING_PLAN.BUNDLE;
  const categoryLabel =
    STORE_CATEGORIES.find((category) => category.key === store.category)
      ?.label ?? "";
  const waiting = isDigital ? null : rentWhileWaiting(store.monthlyRent);
  const matchedBuyers = insights?.matchedBuyers;
  const hasBuyers = Boolean(matchedBuyers && matchedBuyers.count > 0);
  const blocker =
    isDigital && screenshotCount === 0 ? SCREENSHOT_BLOCKER : undefined;

  return (
    <div className={styles.payStep} data-pay-step>
      <header className={styles.header}>
        <p className={styles.kicker}>{copy.kicker}</p>
        <h1 className={styles.title}>
          {copy.title}
          <strong>找到接手人</strong>
        </h1>
        <ul className={styles.promises}>
          {copy.promises.map((promise) => (
            <li key={promise}>{promise}</li>
          ))}
        </ul>
      </header>

      <section className={cn(styles.duo, !hasBuyers && styles.single)}>
        {matchedBuyers && hasBuyers && (
          <BuyersBlock
            matchedBuyers={matchedBuyers}
            tag={copy.buyersTag}
            lookingFor={
              isDigital ? "數位資產" : `${store.city}・${categoryLabel}`
            }
            foot={copy.buyersFoot}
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
          {isDigital ? (
            <DigitalPreview store={store} pinned={isBundle} />
          ) : (
            <StorePreview
              store={store}
              photoUrl={photoUrls[0]}
              pinned={isBundle}
            />
          )}
          <p className={styles.previewNote}>{copy.previewNote}</p>
        </div>
      </section>

      {insights?.site && (
        <StatsBand
          heading={copy.statsHeading}
          stats={[
            insights.site.listings,
            insights.site.buyerClubMembers,
            insights.site.sold,
          ].map((value, index) => ({ label: copy.statsLabels[index], value }))}
          line={
            isDigital ? (
              <>
                刊登費一次付清，成交不另抽成；
                <span className={styles.nowrap}>解鎖費由買家付。</span>
              </>
            ) : (
              "刊登費一次付清，成交不另抽成。"
            )
          }
          source={copy.statsSource}
        />
      )}

      <section className={styles.choose}>
        <div className={styles.chooseHead}>
          <h2>{isDigital ? "完成刊登" : "選擇上架方式"}</h2>
          <span>
            {isDigital
              ? "兩種方案都是一次付清，不會自動扣款"
              : "兩種都是一次付清，不會自動扣款"}
          </span>
        </div>

        {isDigital && (
          <>
            <p className={styles.stepLabel}>
              <span className={styles.stepNumber}>1</span>
              上傳營收與數據截圖
              <span className={styles.required}>必填</span>
              {screenshotCount > 0 && (
                <span className={styles.stepDone}>
                  ✓ 已上傳 {screenshotCount} 張
                </span>
              )}
            </p>
            <div
              className={cn(
                styles.shots,
                screenshotCount === 0 && styles.shotsMissing,
              )}
            >
              <VerificationImageUpload
                storeId={storeId}
                showHeading={false}
                onImagesChanged={setScreenshotCount}
              />
            </div>
            <PrivacyBoxes />
            <p className={styles.stepLabel}>
              <span className={styles.stepNumber}>2</span>
              選擇上架方式
            </p>
          </>
        )}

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

        <PlanChoice
          value={plan}
          onChange={setPlan}
          audience={isDigital ? "digital" : "store"}
        />

        <div className={styles.photos}>
          {isDigital ? (
            <StoreImageUpload
              storeId={storeId}
              heading="其他照片"
              headingBadge="選填"
              note="賣場、社群或網站的畫面，不會公開。上傳前請遮住姓名、Email 等個資。"
            />
          ) : (
            <StoreImageUpload
              storeId={storeId}
              heading="上傳店面照片"
              headingBadge="選填"
              note="可以之後再補。第一張照片會當作刊登封面。"
              onUploadsChange={setPhotoUrls}
            />
          )}
        </div>

        <Checkout storeId={storeId} plan={plan} blocker={blocker} />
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

// * a digital asset's public card never shows a photo: type tags and the
// * anonymity note stand in for it
function DigitalPreview({
  store,
  pinned,
}: {
  store: StoreFields;
  pinned: boolean;
}) {
  const operatingYears = Number(store.operatingYears);
  const monthlyRevenue = Number(store.monthlyRevenue);
  return (
    <div className={styles.storeCard}>
      <div className={styles.cover}>
        <div className={styles.coverTop}>
          {pinned && <span className={styles.coverRibbon}>置頂</span>}
          {store.digitalTypes.map((type) => (
            <span key={type} className={styles.typeTag}>
              {DIGITAL_ASSET_TYPE_LABEL[type]}
            </span>
          ))}
        </div>
        <span className={styles.anonymous}>
          匿名刊登 · 不顯示帳號、網址與賣家
        </span>
      </div>
      <div className={styles.info}>
        <h4>{store.storeName}</h4>
        {(operatingYears > 0 || monthlyRevenue > 0) && (
          <div className={styles.metrics}>
            {operatingYears > 0 && (
              <span>
                經營<b>{operatingYears}</b> 年
              </span>
            )}
            {monthlyRevenue > 0 && (
              <span>
                平均月營收<b>{formatPrice(monthlyRevenue)}</b>
              </span>
            )}
          </div>
        )}
        <div className={styles.priceRow}>
          <b>
            {formatPriceRange(
              Number(store.price) || 0,
              Number(store.priceMax) || undefined,
              store.priceNegotiable,
            )}
          </b>
          <span>查看 →</span>
        </div>
      </div>
    </div>
  );
}

function PrivacyBoxes() {
  return (
    <div className={styles.privacy}>
      <div>
        <b>🔒 不會公開</b>
        截圖和照片只給 Bezold 核對，不會出現在公開頁面。
      </div>
      <div>
        <b>💰 買家付費才看得到</b>
        潛在買家付解鎖費（價格下限 0.5%，最低 NT$500）後才會收到。
      </div>
      <div>
        <b>✋ 只來認真的買家</b>
        願意付解鎖費的人，才會拿到你的聯絡方式。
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
