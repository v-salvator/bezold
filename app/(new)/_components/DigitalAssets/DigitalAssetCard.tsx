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
import { DIGITAL_ASSET_TYPE, type DigitalAssetType, type Store } from "@/types";
import {
  formatDigitalTypes,
  formatPrice,
  formatPriceRange,
} from "@/utils/store";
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

const NOT_PROVIDED = "未提供";

/** A digital asset has no public photo, so its type and numbers lead instead. */
export default function DigitalAssetCard({ asset }: { asset: Store }) {
  const { digitalTypes, operatingYears, monthlyRevenue } = asset;
  const Icon = (digitalTypes?.[0] && TYPE_ICON[digitalTypes[0]]) || Shapes;
  const { amount, negotiable } = splitPriceLabel(
    formatPriceRange(asset.price, asset.priceMax, asset.priceNegotiable),
  );

  return (
    <a href={`/store/${asset.id}`} className={styles.card}>
      <div className={styles.types}>
        <Icon size={20} aria-hidden />
        <span>{formatDigitalTypes(digitalTypes) || "數位資產"}</span>
      </div>
      <div className={styles.body}>
        <h3 title={asset.storeName}>{asset.storeName}</h3>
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
          <span className={styles.cta}>→</span>
        </div>
      </div>
    </a>
  );
}
