import Section from "./Section";
import ListingShelf from "./ListingShelf";
import SectionTitle from "@/components/refactored/SectionTitle";
import { type Store, STORE_STATUS } from "@/types";
import { toSoldTicket } from "@/utils/store";
import styles from "./SoldListings.module.css";

const TITLE = "已頂讓店家";

/** Home 04: stamped tickets without photos — proof that stores do change hands. */
export default function SoldListings({ stores }: { stores: Store[] }) {
  const soldStores = stores.filter(
    (store) => store.status === STORE_STATUS.SOLD,
  );
  if (soldStores.length === 0) return null;

  return (
    <Section>
      <SectionTitle
        num="04"
        title={TITLE}
        sub="— 這些店家已成功頂讓，金額為刊登時的頂讓金 —"
        compact
      />
      <ListingShelf label={TITLE} twoRows>
        {soldStores.map((store) => {
          const { name, meta, price } = toSoldTicket(store);
          return (
            <li key={store.id}>
              <a href={`/store/${store.id}`} className={styles.ticket}>
                <div className={styles.body}>
                  <h3 title={store.storeName}>{name}</h3>
                  <p>{meta || "—"}</p>
                  <b>{price}</b>
                </div>
                <div className={styles.stub}>
                  <span className={styles.stamp}>已頂讓</span>
                </div>
              </a>
            </li>
          );
        })}
      </ListingShelf>
    </Section>
  );
}
