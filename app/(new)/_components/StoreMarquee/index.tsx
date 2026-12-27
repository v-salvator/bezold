import { getMarqueeItems } from "@/firebase/serverUtils/marquee";
import MarqueeTrack, { type MarqueePage } from "./MarqueeTrack";
import styles from "./StoreMarquee.module.css";

/**
 * 跑馬燈 under the menu: stores that paid for a 頂讓加速包. Renders nothing
 * while no store is running.
 */
export default async function StoreMarquee({ page }: { page: MarqueePage }) {
  const items = await getMarqueeItems();
  if (items.length === 0) return null;

  return (
    <section className={styles.strip} aria-label="熱門頂讓">
      <span className={styles.label}>熱門頂讓</span>
      <MarqueeTrack items={items} page={page} />
    </section>
  );
}
