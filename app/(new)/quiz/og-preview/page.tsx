import { notFound } from "next/navigation";
import { INTRO_PALETTE, QUIZ_RESULTS } from "@/constant/quiz";
import { parseResultType } from "@/utils/quiz";
import ShopIllustration from "../_components/ShopIllustration";
import styles from "./page.module.css";

// Dev-only: the 1200×630 share image for /quiz (?r=<type>), laid out for a
// screenshot. The PNGs in public/quiz/ are captured from this page — see
// scripts/quiz-og/README.md. Never served in production.

export const metadata = { robots: { index: false, follow: false } };

export default function QuizOgPreview({
  searchParams,
}: {
  searchParams: { r?: string | string[] };
}) {
  if (process.env.NODE_ENV === "production") notFound();

  const resultType = parseResultType(searchParams.r);
  const result = resultType ? QUIZ_RESULTS[resultType] : null;
  const palette = result?.palette ?? INTRO_PALETTE;

  return (
    <div className={styles.frame} data-og-frame>
      <div className={styles.figure} style={{ background: palette.sky }}>
        <ShopIllustration
          palette={palette}
          sign={result?.sign ?? "頂讓中"}
          label=""
        />
      </div>
      <div className={styles.panel}>
        <p className={styles.header}>
          <span>► 開店人格測驗</span>
          <b>NO. {result?.number ?? "00"}</b>
        </p>
        {result ? (
          <>
            <p className={styles.title}>
              我是「{result.name}」
              <br />
              老闆
            </p>
            <p className={styles.tagline}>{result.tagline}</p>
          </>
        ) : (
          <>
            <p className={styles.title}>
              你適合接<em>哪種店</em>？
            </p>
            <p className={styles.tagline}>10 題，測出你最適合接的店</p>
            <p className={styles.question}>每個上班族心裡，都有一家店</p>
          </>
        )}
        <p className={styles.url}>BEZOLD.COM.TW</p>
      </div>
    </div>
  );
}
