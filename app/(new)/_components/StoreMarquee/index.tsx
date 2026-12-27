import NextLink from "next/link";
import { getMarqueeItems } from "@/firebase/serverUtils/marquee";
import styles from "./StoreMarquee.module.css";

/**
 * 跑馬燈 under the menu: stores that paid for a 頂讓加速包. Renders nothing
 * while no store is running.
 */
export default async function StoreMarquee() {
  const items = await getMarqueeItems();
  if (items.length === 0) return null;

  return (
    <section className={styles.strip} aria-label="熱門頂讓">
      <span className={styles.label}>熱門頂讓</span>
      <div className={styles.viewport}>
        <ul className={styles.group}>
          {items.map(({ id, name, place, price }) => (
            <li key={id}>
              <NextLink href={`/store/${id}`} className={styles.ticket}>
                {place && <span className={styles.place}>{place}</span>}
                <b className={styles.name}>{name}</b>
                <span className={styles.price}>{price}</span>
              </NextLink>
            </li>
          ))}
          <li>
            <NextLink href="/acceleration" className={styles.slot}>
              讓你的店出現在這裡 →
            </NextLink>
          </li>
        </ul>
      </div>
    </section>
  );
}
