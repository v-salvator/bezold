import { useEffect, useState } from "react";
import Link from "next/link";
import Button from "@/components/refactored/Button";
import { trackEvent } from "@/firebase/client";
import { QUIZ_RESULTS, type QuizType } from "@/constant/quiz";
import { cn } from "@/lib/utils";
import {
  quizResultUrl,
  quizShareText,
  scoreAnswers,
  scorePercentages,
  toStoreListParams,
} from "@/utils/quiz";
import QuizBuyerClub from "./QuizBuyerClub";
import shared from "./quiz.module.css";
import styles from "./QuizResult.module.css";

const SHARE_HINT = "截圖左邊的人格卡，分享到限動或 Threads，看看朋友是哪一型。";
const COPIED = "已複製，貼到 Threads 或 LINE 吧。";

const BROWSE_NOTE =
  "BEZOLD 是零佣金的頂讓平台，店家資訊由賣家自行提供，接手前請直接跟賣家確認細節。";

// The visitor's own result: who they are, what to watch out for, their
// 開店成分, and the way into the buyer club and the listings.
export default function QuizResult({
  resultType,
  answers,
  onRestart,
}: {
  resultType: QuizType;
  answers: number[];
  onRestart: () => void;
}) {
  const result = QUIZ_RESULTS[resultType];
  const rows = scorePercentages(scoreAnswers(answers));
  const storeListQuery = toStoreListParams(answers).toString();
  const storeListHref = storeListQuery
    ? `/store-list?${storeListQuery}`
    : "/store-list";
  // * the line under the buttons: the hint, then what the share did
  const [shareMessage, setShareMessage] = useState(SHARE_HINT);
  // * phones get the native share sheet; known only after mount
  const [canShare, setCanShare] = useState(false);
  useEffect(() => setCanShare(typeof navigator.share === "function"), []);

  async function copyShareText(url: string) {
    const text = quizShareText(resultType, url);
    try {
      await navigator.clipboard.writeText(text);
      setShareMessage(COPIED);
      trackEvent("quiz_share", { result_type: resultType, method: "copy" });
    } catch {
      // * clipboard blocked: show the text so it can be copied by hand
      setShareMessage(text);
    }
  }

  async function share() {
    const url = quizResultUrl(
      resultType,
      process.env.NEXT_PUBLIC_APP_URL || window.location.origin,
    );
    if (!canShare) return copyShareText(url);
    try {
      await navigator.share({
        title: "你適合接哪種店？",
        text: quizShareText(resultType),
        url,
      });
      trackEvent("quiz_share", { result_type: resultType, method: "native" });
    } catch (error) {
      // * the visitor closed the share sheet: nothing was shared
      if ((error as Error).name === "AbortError") return;
      await copyShareText(url);
    }
  }

  return (
    <>
      <p className={shared.eyebrow}>► YOUR RESULT · 你的開店人格</p>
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

      <QuizBuyerClub resultType={resultType} answers={answers} />

      <div className={styles.actions}>
        <Button size="lg" variant="ghost" onClick={share}>
          {canShare ? "分享結果" : "複製分享文字"}
        </Button>
        <Button size="lg" variant="ghost" onClick={onRestart}>
          再測一次
        </Button>
      </div>
      <p className={styles.small} aria-live="polite">
        {shareMessage}
      </p>

      <ResultSection number="01" title="你的強項">
        <p>{result.strength}</p>
      </ResultSection>
      <div className={styles.reality}>
        <span className={styles.realityTag}>實話提醒</span>
        <p>{result.pitfall}</p>
      </div>
      <ResultSection number="02" title="接店前，先問前店主這兩題">
        <ol className={styles.asks}>
          {result.askBeforeBuying.map((question) => (
            <li key={question}>{question}</li>
          ))}
        </ol>
      </ResultSection>
      <ResultSection number="03" title="你的開店成分">
        <div className={styles.mix}>
          {rows.map((row) => (
            <div
              key={row.type}
              className={cn(
                styles.mixRow,
                row.type === resultType && styles.winner,
              )}
            >
              <span>{QUIZ_RESULTS[row.type].name}</span>
              <span className={styles.track}>
                <i style={{ width: `${row.percent}%` }} />
              </span>
              <span className={styles.percent}>{row.percent}%</span>
            </div>
          ))}
        </div>
      </ResultSection>
      <ResultSection number="04" title="想看現在有哪些店在頂讓？">
        <p className={styles.browseNote}>{BROWSE_NOTE}</p>
        <Link className={styles.browseLink} href={storeListHref}>
          瀏覽符合的店 →
        </Link>
      </ResultSection>
    </>
  );
}

function ResultSection({
  number,
  title,
  children,
}: {
  number: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className={styles.section}>
      <div className={styles.sectionHead}>
        <b>{number}</b>
        <h3>{title}</h3>
      </div>
      {children}
    </div>
  );
}
