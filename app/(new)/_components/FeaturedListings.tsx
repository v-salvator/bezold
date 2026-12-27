import Section, { type SectionVariant } from "./Section";
import ListingShelf from "./ListingShelf";
import SectionTitle from "@/components/refactored/SectionTitle";
import styles from "./FeaturedListings.module.css";
import StoreCard from "@/components/refactored/StoreCard";
import { type Store, STORE_STATUS } from "@/types";
import { toCard, toCompactCard } from "@/utils/store";

type Props = {
  stores: Store[];
  num?: string;
  title?: string;
  sub?: string;
  subLink?: {
    label: string;
    href: string;
    event?: string;
    eventParams?: Record<string, unknown>;
  };
  more?: string;
  moreHref?: string;
  variant?: SectionVariant;
  /** Home page: shorter cards that swipe sideways on phones. */
  shelf?: boolean;
  /** `shelf` on phones: label of the last card, which links to `moreHref`. */
  endLabel?: string;
};

export default function FeaturedListings({
  stores,
  num = "01",
  title = "編輯精選",
  sub = "— 編輯挑選，含設備、地段佳 —",
  subLink,
  more = "看全部 →",
  moreHref,
  variant = "alt",
  shelf = false,
  endLabel,
}: Props) {
  const visibleStores = stores.filter(
    (store) => store.status === STORE_STATUS.APPROVED,
  );

  if (visibleStores.length === 0) return null;

  return (
    <Section variant={variant}>
      <SectionTitle
        num={num}
        title={title}
        sub={sub}
        subLink={subLink}
        more={more}
        moreHref={moreHref}
        compact={shelf}
      />
      {shelf ? (
        <ListingShelf
          label={title}
          end={
            endLabel && moreHref
              ? { label: endLabel, href: moreHref }
              : undefined
          }
        >
          {visibleStores.map((store) => (
            <li key={store.id}>
              <a href={`/store/${store.id}`} className={styles.cardLink}>
                <StoreCard card={toCompactCard(store)} compact />
              </a>
            </li>
          ))}
        </ListingShelf>
      ) : (
        <div className={styles.listings}>
          {visibleStores.map((store) => (
            <a
              key={store.id}
              href={`/store/${store.id}`}
              className={styles.cardLink}
            >
              <StoreCard card={toCard(store)} />
            </a>
          ))}
        </div>
      )}
    </Section>
  );
}
