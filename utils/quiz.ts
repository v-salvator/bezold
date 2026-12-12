import {
  QUIZ_BUDGET_KEY_BY_BUDGET,
  QUIZ_CATEGORY_BY_STORE_TYPE,
  QUIZ_QUESTIONS,
  QUIZ_RESULTS,
  QUIZ_TYPES,
  type QuizAnswerKey,
  type QuizType,
} from "../constant/quiz.ts";
import { amountItems } from "../constant/amount.ts";

// 開店人格測驗 scoring and answer mapping. Pure, relative imports only, so
// `node --test` covers it. `answers[questionIndex]` is the chosen option's
// index in QUIZ_QUESTIONS.

export type QuizScores = Record<QuizType, number>;

export interface QuizScoreRow {
  type: QuizType;
  score: number;
  percent: number;
}

// * each chosen option adds +1 to each of its types; the region question
// * has no types, so it adds nothing
export function scoreAnswers(answers: number[]): QuizScores {
  const scores = Object.fromEntries(
    QUIZ_TYPES.map((type) => [type, 0]),
  ) as QuizScores;
  answers.forEach((optionIndex, questionIndex) => {
    const option = QUIZ_QUESTIONS[questionIndex]?.options[optionIndex];
    option?.types.forEach((type) => {
      scores[type] += 1;
    });
  });
  return scores;
}

// * highest score wins; on a tie the earlier type in QUIZ_TYPES wins
// * (night > slow > cash > craft > scale)
export function pickWinner(scores: QuizScores): QuizType {
  return QUIZ_TYPES.reduce<QuizType>(
    (best, type) => (scores[type] > scores[best] ? type : best),
    QUIZ_TYPES[0],
  );
}

// * 開店成分 %: score ÷ total, rounded per row as in the prototype (rows may
// * not add up to 100). Sorted high to low; ties keep QUIZ_TYPES order.
export function scorePercentages(scores: QuizScores): QuizScoreRow[] {
  const total = QUIZ_TYPES.reduce((sum, type) => sum + scores[type], 0) || 1;
  return QUIZ_TYPES.map((type) => ({
    type,
    score: scores[type],
    percent: Math.round((scores[type] / total) * 100),
  })).sort((first, second) => second.score - first.score);
}

// * `?r=` from the URL — Next.js gives a string, an array or undefined
export function parseResultType(
  value: string | string[] | null | undefined,
): QuizType | null {
  if (typeof value !== "string") return null;
  return (QUIZ_TYPES as readonly string[]).includes(value)
    ? (value as QuizType)
    : null;
}

// * a full set of answers, e.g. read back from sessionStorage
export function isCompleteAnswers(value: unknown): value is number[] {
  return (
    Array.isArray(value) &&
    value.length === QUIZ_QUESTIONS.length &&
    value.every(
      (optionIndex, questionIndex) =>
        Number.isInteger(optionIndex) &&
        optionIndex >= 0 &&
        optionIndex < QUIZ_QUESTIONS[questionIndex].options.length,
    )
  );
}

// * the chosen option's label for a keyed question (budget, store type,
// * region); "" when unanswered
export function answerLabel(answers: number[], key: QuizAnswerKey): string {
  const questionIndex = QUIZ_QUESTIONS.findIndex(
    (question) => question.key === key,
  );
  const optionIndex = answers[questionIndex];
  if (questionIndex < 0 || optionIndex === undefined) return "";
  return QUIZ_QUESTIONS[questionIndex].options[optionIndex]?.label ?? "";
}

// * buyer club form prefill; "" where the answer has no exact mapping
export function toBuyerPrefill(answers: number[]): {
  category: string;
  budgetKey: string;
} {
  return {
    category:
      QUIZ_CATEGORY_BY_STORE_TYPE[answerLabel(answers, "store_type")] ?? "",
    budgetKey: QUIZ_BUDGET_KEY_BY_BUDGET[answerLabel(answers, "budget")] ?? "",
  };
}

// * /store-list filters for signed-in members, built like HeroSplit's
// * BuyerForm: category, then the budget range's bounds (an open end is left
// * out)
export function toStoreListParams(answers: number[]): URLSearchParams {
  const { category, budgetKey } = toBuyerPrefill(answers);
  const params = new URLSearchParams();
  if (category) params.set("category", category);
  const amountItem = amountItems.find((item) => item.key === budgetKey);
  if (amountItem) {
    const [min, max] = amountItem.value;
    if (min) params.set("amountMin", String(min));
    if (max !== Number.POSITIVE_INFINITY) params.set("amountMax", String(max));
  }
  return params;
}

// * the share link for a result; `siteUrl` is NEXT_PUBLIC_APP_URL
export function quizResultUrl(resultType: QuizType, siteUrl: string): string {
  return new URL(`/quiz?r=${resultType}`, siteUrl).toString();
}

// * the prototype's share text, with the result link in place of its bare
// * domain; without a link (native share passes it separately) it ends at 來測測
export function quizShareText(resultType: QuizType, url?: string): string {
  const result = QUIZ_RESULTS[resultType];
  const text = `我是「${result.name}」老闆，最適合接${result.fitStores.slice(0, 3).join("、")}。你適合接哪種店？來測測`;
  return url ? `${text} ${url}` : text;
}
