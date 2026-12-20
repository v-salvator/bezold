"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { onAuthStateChanged } from "firebase/auth";
import { auth, trackEvent } from "@/firebase/client";
import { QUIZ_RESULTS, type QuizType } from "@/constant/quiz";
import { answerLabel, toBuyerPrefill, toStoreListParams } from "@/utils/quiz";
import BuyerClubForm, {
  useBuyerClubFields,
} from "@/app/(new)/_components/BuyerClubForm";
import shared from "./quiz.module.css";
import styles from "./QuizBuyerClub.module.css";

// * sign_up, verification email and user-doc attribution for quiz signups
const QUIZ_SOURCE = "quiz_shop_type";

const FORM_COPY = {
  submit: "免費加入買家俱樂部 →",
  submitLoading: "建立中…",
  verifyContext: "驗證信箱後就完成加入，符合你的店上架會通知你",
};

// The result page's way into the buyer club. Signed out: the buyer club
// signup form, prefilled from the quiz where the answers map exactly.
// Signed in: a link to the matching listings. Nothing about the quiz is
// stored — the account gets the same data as a popup signup.
export default function QuizBuyerClub({
  resultType,
  answers,
}: {
  resultType: QuizType;
  answers: number[];
}) {
  const result = QUIZ_RESULTS[resultType];
  const fields = useBuyerClubFields(toBuyerPrefill(answers));
  // * gate on the first auth callback, so a member never sees the form flash
  const [authReady, setAuthReady] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  // * signup() signs the visitor in before it resolves; keep the form and
  // * then the 驗證信箱 step on screen instead of jumping to the member link
  const [signupPhase, setSignupPhase] = useState<
    "idle" | "submitting" | "verify"
  >("idle");

  useEffect(
    () =>
      onAuthStateChanged(auth, (firebaseUser) => {
        setIsLoggedIn(Boolean(firebaseUser));
        setAuthReady(true);
      }),
    [],
  );

  const resultPath = `/quiz?r=${resultType}`;
  const storeListQuery = toStoreListParams(answers).toString();
  const storeListHref = storeListQuery
    ? `/store-list?${storeListQuery}`
    : "/store-list";
  const showForm = !isLoggedIn || signupPhase !== "idle";

  return (
    <div className={styles.club}>
      <p className={shared.eyebrow}>► BUYER CLUB · 買家俱樂部</p>
      <h3 className={styles.title}>
        符合「{result.name}」的店，一上架就通知你
      </h3>
      <p className={styles.lede}>
        {`免費加入 BEZOLD 買家俱樂部，依你的預算（${answerLabel(answers, "budget")}）和地區（${answerLabel(answers, "region")}）推薦正在頂讓的店。`}
      </p>
      {authReady &&
        (showForm ? (
          <div className={styles.formPanel}>
            <BuyerClubForm
              fields={fields}
              copy={FORM_COPY}
              signupSource={QUIZ_SOURCE}
              verificationSource={QUIZ_SOURCE}
              redirectPath={resultPath}
              loginHref={`/login?redirect=${encodeURIComponent(resultPath)}`}
              headingId="quizBuyerClubTitle"
              showLoginOnEmailInUse
              onSubmitStart={() => setSignupPhase("submitting")}
              onSignedUp={() => {
                setSignupPhase("verify");
                trackEvent("quiz_signup", { result_type: resultType });
              }}
              onSubmitFailed={() => setSignupPhase("idle")}
              onVerifyDone={() => setSignupPhase("idle")}
            />
          </div>
        ) : (
          <Link className={styles.memberLink} href={storeListHref}>
            看符合你的頂讓店 →
          </Link>
        ))}
    </div>
  );
}
