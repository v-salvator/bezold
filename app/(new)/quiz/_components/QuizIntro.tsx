import Button from "@/components/refactored/Button";
import shared from "./quiz.module.css";
import styles from "./QuizIntro.module.css";

const LEAD =
  "10 個情境題，測出你的開店人格、最適合的店型，還有你這型最容易踩的雷。測完看看現在有哪些符合你的店正在頂讓。";

const STEPS = [
  "回答 10 個開店情境題",
  "拿到你的開店人格卡，截圖分享",
  "加入買家俱樂部，收到符合你的頂讓店",
];

export default function QuizIntro({ onStart }: { onStart: () => void }) {
  return (
    <>
      <p className={shared.eyebrow}>► SHOP PERSONALITY · 開店人格測驗</p>
      <h1 className={styles.title}>
        你適合接<em>哪種店</em>？
      </h1>
      <p className={styles.lead}>{LEAD}</p>
      <Button size="lg" onClick={onStart}>
        開始測驗 →
      </Button>
      <ul className={styles.meta}>
        <li>10 題</li>
        <li>約 2 分鐘</li>
        <li>不用註冊</li>
      </ul>
      <div className={styles.steps}>
        {STEPS.map((step, index) => (
          <div key={step} className={styles.step}>
            <b className={styles.stepNumber}>{index + 1}</b>
            {step}
          </div>
        ))}
      </div>
    </>
  );
}
