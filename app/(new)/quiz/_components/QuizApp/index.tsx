"use client";

import { useEffect, useRef, useState } from "react";
import {
  INTRO_PALETTE,
  QUIZ_QUESTIONS,
  QUIZ_RESULTS,
  type QuizType,
} from "@/constant/quiz";
import { trackEvent } from "@/firebase/client";
import { isCompleteAnswers, pickWinner, scoreAnswers } from "@/utils/quiz";
import QuizCard from "../QuizCard";
import QuizIntro from "../QuizIntro";
import QuizQuestion from "../QuizQuestion";
import QuizResult from "../QuizResult";
import QuizSharedResult from "../QuizSharedResult";
import styles from "./QuizApp.module.css";

// * the visitor's own answers, kept in this tab only, so a reload or the
// * return from /login shows their result again. Nothing is sent anywhere.
const STORAGE_KEY = "quizLastResult";
// * the prototype's pause between a tap and the next question
const ADVANCE_DELAY_MS = 180;

type QuizView =
  // * `?r=` given: waiting for the client to tell own result from shared
  | { name: "pending" }
  | { name: "intro" }
  // * someone else's result, from a share link
  | { name: "shared"; resultType: QuizType }
  | { name: "question"; questionIndex: number; answers: number[] }
  | { name: "result"; resultType: QuizType; answers: number[] };

function readSavedAnswers(): number[] | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? "null");
    return isCompleteAnswers(saved) ? saved : null;
  } catch {
    return null;
  }
}

function saveAnswers(answers: number[] | null) {
  try {
    if (answers) sessionStorage.setItem(STORAGE_KEY, JSON.stringify(answers));
    else sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // * storage disabled: a reload then shows the shared card. Fine.
  }
}

// * the URL only ever changes here, without a navigation, so the page never
// * remounts mid-quiz
function replaceUrl(resultType: QuizType | null) {
  window.history.replaceState(
    null,
    "",
    resultType ? `/quiz?r=${resultType}` : "/quiz",
  );
}

// 開店人格測驗: the card on one side, the current view on the other.
// `initialType` is the parsed `?r=`; the server can't see this tab's saved
// answers, so it renders the card for that type and leaves the view pending.
export default function QuizApp({
  initialType,
}: {
  initialType: QuizType | null;
}) {
  const [view, setView] = useState<QuizView>(
    initialType ? { name: "pending" } : { name: "intro" },
  );
  const mainRef = useRef<HTMLElement>(null);
  const advanceTimer = useRef<number>();

  useEffect(() => {
    if (!initialType) return;
    const saved = readSavedAnswers();
    if (saved && pickWinner(scoreAnswers(saved)) === initialType) {
      setView({ name: "result", resultType: initialType, answers: saved });
    } else {
      setView({ name: "shared", resultType: initialType });
    }
  }, [initialType]);

  useEffect(() => () => window.clearTimeout(advanceTimer.current), []);

  // * on a phone the card sits above the questions; bring the next view's
  // * top back into sight only when it has scrolled away
  function revealMain() {
    const main = mainRef.current;
    if (main && main.getBoundingClientRect().top < 0) {
      main.scrollIntoView({ block: "start" });
    }
  }

  function startQuiz() {
    if (view.name === "shared") {
      trackEvent("quiz_start", {
        entry_point: "shared_result",
        shared_type: view.resultType,
      });
      // * the URL no longer names a result while this visitor takes the quiz
      replaceUrl(null);
    } else {
      trackEvent("quiz_start", { entry_point: "intro" });
    }
    setView({ name: "question", questionIndex: 0, answers: [] });
    revealMain();
  }

  function restart() {
    saveAnswers(null);
    replaceUrl(null);
    setView({ name: "intro" });
    window.scrollTo({ top: 0 });
  }

  function selectOption(optionIndex: number) {
    if (view.name !== "question") return;
    const { questionIndex } = view;
    const answers = [...view.answers];
    answers[questionIndex] = optionIndex;
    trackEvent("quiz_answer", { question_number: questionIndex + 1 });
    // * show the choice highlighted, then move on
    setView({ name: "question", questionIndex, answers });
    window.clearTimeout(advanceTimer.current);
    advanceTimer.current = window.setTimeout(() => {
      if (questionIndex < QUIZ_QUESTIONS.length - 1) {
        setView({
          name: "question",
          questionIndex: questionIndex + 1,
          answers,
        });
      } else {
        const resultType = pickWinner(scoreAnswers(answers));
        trackEvent("quiz_complete", { result_type: resultType });
        saveAnswers(answers);
        replaceUrl(resultType);
        setView({ name: "result", resultType, answers });
      }
      revealMain();
    }, ADVANCE_DELAY_MS);
  }

  function goBack() {
    if (view.name !== "question") return;
    window.clearTimeout(advanceTimer.current);
    if (view.questionIndex === 0) setView({ name: "intro" });
    else
      setView({
        name: "question",
        questionIndex: view.questionIndex - 1,
        answers: view.answers,
      });
  }

  const cardType =
    view.name === "result" || view.name === "shared"
      ? view.resultType
      : view.name === "pending"
        ? initialType
        : null;
  const cardResult = cardType ? QUIZ_RESULTS[cardType] : null;

  return (
    <div className={styles.app}>
      <aside className={styles.side} aria-label="你的開店人格卡">
        {cardResult ? (
          <QuizCard
            number={cardResult.number}
            title={`我是「${cardResult.name}」老闆`}
            subtitle={cardResult.tagline}
            palette={cardResult.palette}
            sign={cardResult.sign}
          />
        ) : (
          <QuizCard
            number="00"
            title="每個上班族心裡，都有一家店"
            subtitle="10 題，測出你最適合接的店"
            palette={INTRO_PALETTE}
            sign="頂讓中"
          />
        )}
      </aside>
      <main ref={mainRef} className={styles.main} aria-live="polite">
        {view.name === "intro" && <QuizIntro onStart={startQuiz} />}
        {view.name === "question" && (
          <QuizQuestion
            questionIndex={view.questionIndex}
            selectedOption={view.answers[view.questionIndex]}
            onSelect={selectOption}
            onBack={goBack}
          />
        )}
        {view.name === "shared" && (
          <QuizSharedResult resultType={view.resultType} onStart={startQuiz} />
        )}
        {view.name === "result" && (
          <QuizResult
            resultType={view.resultType}
            answers={view.answers}
            onRestart={restart}
          />
        )}
      </main>
    </div>
  );
}
