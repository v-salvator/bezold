import type { ShopPalette } from "@/constant/quiz";
import ShopIllustration from "./ShopIllustration";
import styles from "./QuizCard.module.css";

// The 開店人格卡 — the screenshot-and-share card: number, shop drawing,
// 「我是「X」老闆」 and the tagline.
export default function QuizCard({
  number,
  title,
  subtitle,
  palette,
  sign,
}: {
  number: string;
  title: string;
  subtitle: string;
  palette: ShopPalette;
  sign: string;
}) {
  return (
    <div className={styles.card}>
      <p className={styles.header}>
        <span>► 開店人格測驗</span>
        <b className={styles.number}>NO. {number}</b>
      </p>
      <div className={styles.figure} style={{ background: palette.sky }}>
        <ShopIllustration palette={palette} sign={sign} />
      </div>
      <div className={styles.caption}>
        <div className={styles.title}>{title}</div>
        <div className={styles.subtitle}>
          <span>{subtitle}</span>
          <span className={styles.url}>BEZOLD.COM.TW</span>
        </div>
      </div>
    </div>
  );
}
