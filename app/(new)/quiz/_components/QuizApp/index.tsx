"use client";

import { INTRO_PALETTE } from "@/constant/quiz";
import QuizCard from "../QuizCard";
import QuizIntro from "../QuizIntro";
import styles from "./QuizApp.module.css";

// 開店人格測驗: the card on one side, the current view on the other.
export default function QuizApp() {
  return (
    <div className={styles.app}>
      <aside className={styles.side} aria-label="你的開店人格卡">
        <QuizCard
          number="00"
          title="每個上班族心裡，都有一家店"
          subtitle="10 題，測出你最適合接的店"
          palette={INTRO_PALETTE}
          sign="頂讓中"
        />
      </aside>
      <main className={styles.main} aria-live="polite">
        <QuizIntro onStart={() => {}} />
      </main>
    </div>
  );
}
