import {
  Cloud,
  Globe,
  Mail,
  Package,
  Shapes,
  ShoppingBag,
  Smartphone,
  Users,
  type LucideIcon,
} from "lucide-react";
import {
  DIGITAL_ASSET_TYPE,
  type DigitalAssetType,
  STORE_STATUS,
} from "@/types";
import {
  type DigitalAssetSummary,
  formatDigitalTypes,
  formatPrice,
  formatPriceRange,
  tagRibbon,
} from "@/utils/store";
import { cn } from "@/lib/utils";
import type { RibbonVariant } from "@/components/refactored/StoreCard";
import { splitPriceLabel } from "@/utils/listingLabel";
import styles from "./DigitalAssetCard.module.css";

const TYPE_ICON: Record<DigitalAssetType, LucideIcon> = {
  [DIGITAL_ASSET_TYPE.SOCIAL]: Users,
  [DIGITAL_ASSET_TYPE.WEBSITE]: Globe,
  [DIGITAL_ASSET_TYPE.ECOMMERCE]: ShoppingBag,
  [DIGITAL_ASSET_TYPE.APP]: Smartphone,
  [DIGITAL_ASSET_TYPE.SAAS]: Cloud,
  [DIGITAL_ASSET_TYPE.NEWSLETTER]: Mail,
  [DIGITAL_ASSET_TYPE.DIGITAL_PRODUCT]: Package,
  [DIGITAL_ASSET_TYPE.OTHERS]: Shapes,
};

const TAG_CLASS: Record<RibbonVariant, string | undefined> = {
  default: undefined,
  mus: styles.tagMus,
  sage: styles.tagSage,
  // * never a tag here: sold listings get the stamp
  sold: undefined,
};

const NOT_PROVIDED = "未提供";

/** A digital asset has no public photo, so its type and numbers lead instead. */
export default function DigitalAssetCard({
  asset,
  detailed = false,
  titleTag: TitleTag = "h3",
}: {
  asset: DigitalAssetSummary;
  /** /digital-assets: adds the description, 精選 / 急售 tag and 已頂讓 stamp. */
  detailed?: boolean;
  titleTag?: "h2" | "h3";
}) {
  const { digitalTypes, operatingYears, monthlyRevenue } = asset;
  const Icon = (digitalTypes?.[0] && TYPE_ICON[digitalTypes[0]]) || Shapes;
  const { amount, negotiable } = splitPriceLabel(
    formatPriceRange(asset.price, asset.priceMax, asset.priceNegotiable),
  );

  const sold = detailed && asset.status === STORE_STATUS.SOLD;
  const tag = detailed && !sold ? tagRibbon(asset) : undefined;

  return (
    <a
      href={`/store/${asset.id}`}
      className={cn(
        styles.card,
        detailed && styles.detailed,
        sold && styles.sold,
      )}
    >
      <div className={styles.types}>
        <Icon size={20} aria-hidden />
        <span>{formatDigitalTypes(digitalTypes) || "數位資產"}</span>
        {tag && (
          <em className={cn(styles.tag, TAG_CLASS[tag.variant])}>
            {tag.label}
          </em>
        )}
      </div>
      <div className={styles.body}>
        <TitleTag className={styles.title} title={asset.storeName}>
          {asset.storeName}
        </TitleTag>
        {detailed && asset.description && (
          <p className={styles.description}>{asset.description}</p>
        )}
        <dl className={styles.facts}>
          <div>
            <dt>經營</dt>
            <dd>
              {operatingYears != null ? `${operatingYears} 年` : NOT_PROVIDED}
            </dd>
          </div>
          <div>
            <dt>月營收</dt>
            <dd>
              {monthlyRevenue != null
                ? formatPrice(monthlyRevenue)
                : NOT_PROVIDED}
            </dd>
          </div>
        </dl>
        <div className={styles.price}>
          <b>
            {amount}
            {negotiable && <small>可面議</small>}
          </b>
          {sold ? (
            <span className={styles.stamp}>已頂讓</span>
          ) : (
            <span className={styles.cta}>→</span>
          )}
        </div>
      </div>
    </a>
  );
}
