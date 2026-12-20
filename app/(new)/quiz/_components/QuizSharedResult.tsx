import Button from "@/components/refactored/Button";
import { QUIZ_RESULTS, type QuizType } from "@/constant/quiz";
import shared from "./quiz.module.css";
import styles from "./QuizSharedResult.module.css";

// Someone else's result, opened from a share link: the card's type, without
// their scores, and an invitation to take the quiz.
export default function QuizSharedResult({
  resultType,
  onStart,
}: {
  resultType: QuizType;
  onStart: () => void;
}) {
  const result = QUIZ_RESULTS[resultType];
  return (
    <>
      <p className={shared.eyebrow}>► SHOP PERSONALITY · 開店人格測驗</p>
      <h2 className={shared.resultName}>{result.name}</h2>
      <p className={shared.resultTagline}>{result.tagline}</p>
      <p className={shared.resultDescription}>{result.description}</p>
      <div className={styles.chipsRow}>
        <ul className={shared.chips}>
          {result.fitStores.map((store) => (
            <li key={store}>{store}</li>
          ))}
        </ul>
      </div>
      <div className={styles.invite}>
        <p className={styles.inviteText}>朋友測出來是{result.name}，你呢？</p>
        <Button size="lg" onClick={onStart}>
          我也要測 →
        </Button>
      </div>
    </>
  );
}
