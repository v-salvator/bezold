"use client";

import { cn } from "@/lib/utils";
import { ACCELERATION_PLANS } from "@/constant/acceleration";
import {
  ACCELERATION_BUNDLE_DISCOUNT,
  ACCELERATION_BUNDLE_ITEM_NAME,
  ACCELERATION_LIST_PRICE,
  LISTING_FEE_AMOUNT,
  LISTING_PLAN,
  planAmount,
} from "@/constant/payment";
import type { ListingPlan } from "@/types";
import styles from "./PlanChoice.module.css";

const hotPlan = ACCELERATION_PLANS.find((plan) => plan.id === "hot");
const rowText = (icon: string) =>
  hotPlan?.rows.find((row) => row.icon === icon)?.text ?? "";

const money = (amount: number) => `NT$ ${amount.toLocaleString()}`;

// * 刊登 NT$500 or 刊登＋熱門加速包 NT$3,500, as native radios. Used on the /sell
// * pay step and, compact, on an unpaid /my-listings card. `audience` only
// * changes the wording: a store, or a digital asset.
export default function PlanChoice({
  value,
  onChange,
  audience = "store",
  compact = false,
  name = "listing-plan",
}: {
  value: ListingPlan;
  onChange: (plan: ListingPlan) => void;
  audience?: "store" | "digital";
  compact?: boolean;
  name?: string;
}) {
  const isStore = audience === "store";
  const listingFeatures = [
    "完整刊登頁面，刊登到頂讓為止",
    isStore ? "出現在店家列表、搜尋與分類頁" : "出現在數位資產列表與分類頁",
    "之後修改內容不另收費",
  ];
  // * the 預估瀏覽 row is written for stores, so digital assets leave it out
  const bundleExtras = [
    rowText("period"),
    ...(isStore ? [rowText("views")] : []),
    ...(hotPlan?.features ?? []),
  ].filter(Boolean);

  return (
    <div className={cn(styles.plans, compact && styles.compact)}>
      <div role="radiogroup" aria-label="上架方式" className={styles.group}>
        <Plan
          name={name}
          plan={LISTING_PLAN.LISTING}
          checked={value === LISTING_PLAN.LISTING}
          onChange={onChange}
          title="刊登到頂讓為止"
          sub={isStore ? "讓找店的買家看到你的店" : "讓找數位資產的買家看到你"}
          price={money(LISTING_FEE_AMOUNT)}
          features={compact ? [] : listingFeatures}
        />
        <Plan
          name={name}
          plan={LISTING_PLAN.BUNDLE}
          checked={value === LISTING_PLAN.BUNDLE}
          onChange={onChange}
          title={`刊登＋${ACCELERATION_BUNDLE_ITEM_NAME}`}
          badge="最快找到買家"
          sub="我們幫你主動找買家"
          price={money(planAmount(LISTING_PLAN.BUNDLE))}
          wasPrice={money(LISTING_FEE_AMOUNT + ACCELERATION_LIST_PRICE)}
          features={compact ? [] : ["包含刊登的全部內容"]}
          extras={compact ? [] : bundleExtras}
          deal={`🎁 上架時一起加購，現折 NT$${ACCELERATION_BUNDLE_DISCOUNT}`}
        />
      </div>
      {!compact && (
        <p className={styles.breakdown}>
          刊登費 {money(LISTING_FEE_AMOUNT)} ＋ {ACCELERATION_BUNDLE_ITEM_NAME}{" "}
          {money(ACCELERATION_LIST_PRICE)}（
          {rowText("google").replace("：", " ")} ＋{" "}
          {rowText("service").replace("：", " ")}）− 上架優惠 NT$
          {ACCELERATION_BUNDLE_DISCOUNT}
        </p>
      )}
    </div>
  );
}

function Plan({
  name,
  plan,
  checked,
  onChange,
  title,
  badge,
  sub,
  price,
  wasPrice,
  features,
  extras = [],
  deal,
}: {
  name: string;
  plan: ListingPlan;
  checked: boolean;
  onChange: (plan: ListingPlan) => void;
  title: string;
  badge?: string;
  sub: string;
  price: string;
  wasPrice?: string;
  features: string[];
  extras?: string[];
  deal?: string;
}) {
  return (
    <label className={cn(styles.plan, checked && styles.checked)}>
      <input
        type="radio"
        className={styles.input}
        name={name}
        value={plan}
        checked={checked}
        onChange={() => onChange(plan)}
      />
      <span className={styles.top}>
        <span className={styles.radio} aria-hidden />
        <span className={styles.name}>{title}</span>
        {badge && <span className={styles.badge}>{badge}</span>}
      </span>
      <span className={styles.sub}>{sub}</span>
      <span className={styles.price}>
        <span className={styles.now}>{price}</span>
        {wasPrice && <s className={styles.was}>{wasPrice}</s>}
        <span className={styles.unit}>一次付清</span>
      </span>
      {(features.length > 0 || extras.length > 0) && (
        <span className={styles.features}>
          {features.map((feature) => (
            <span key={feature} className={styles.feature}>
              {feature}
            </span>
          ))}
          {extras.map((extra) => (
            <span key={extra} className={cn(styles.feature, styles.extra)}>
              {extra}
            </span>
          ))}
        </span>
      )}
      {deal && <span className={styles.deal}>{deal}</span>}
    </label>
  );
}
