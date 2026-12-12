import { QUIZ_QUESTIONS } from "@/constant/quiz";
import { cn } from "@/lib/utils";
import shared from "./quiz.module.css";
import styles from "./QuizQuestion.module.css";

const OPTION_LETTERS = ["A", "B", "C", "D", "E"];

export default function QuizQuestion({
  questionIndex,
  selectedOption,
  onSelect,
  onBack,
}: {
  questionIndex: number;
  selectedOption: number | undefined;
  onSelect: (optionIndex: number) => void;
  // * 上一題, or back to the intro from the first question
  onBack: () => void;
}) {
  const question = QUIZ_QUESTIONS[questionIndex];
  const total = QUIZ_QUESTIONS.length;
  return (
    <>
      <div className={styles.stepRow}>
        <p className={shared.eyebrow}>
          ► Q {String(questionIndex + 1).padStart(2, "0")} / {total}
        </p>
        <button type="button" className={styles.backButton} onClick={onBack}>
          {questionIndex === 0 ? "← 回首頁" : "← 上一題"}
        </button>
      </div>
      <div
        className={styles.progress}
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={questionIndex}
      >
        <i
          className={styles.progressFill}
          style={{ width: `${(questionIndex / total) * 100}%` }}
        />
      </div>
      <h2 className={styles.question}>{question.question}</h2>
      <div className={styles.options}>
        {question.options.map((option, optionIndex) => (
          <button
            key={option.label}
            type="button"
            className={cn(
              styles.option,
              selectedOption === optionIndex && styles.selected,
            )}
            aria-pressed={selectedOption === optionIndex}
            onClick={() => onSelect(optionIndex)}
          >
            <b className={styles.letter}>{OPTION_LETTERS[optionIndex]}</b>
            <span>{option.label}</span>
          </button>
        ))}
      </div>
      {question.key && (
        <p className={styles.hint}>這題沒有標準答案，用來幫你配對適合的店。</p>
      )}
    </>
  );
}
