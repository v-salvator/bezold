import { Suspense } from "react";
import type { Metadata } from "next";
import AuthNav from "../../_components/AuthNav";
import AuthActionContent from "./_components/AuthActionContent";
import styles from "./page.module.css";

// * Firebase's auth emails (verify email, reset password, recover email) link
// * here once the project's custom action URL is set — see
// * docs/analytics-events.md → Firebase email links. The URL carries a one-time
// * code, so the page is never indexed and never sends analytics.
export const metadata: Metadata = {
  title: "帳號驗證",
  robots: { index: false, follow: false },
};

export default function AuthActionPage() {
  return (
    <>
      <AuthNav variant="verify" />
      <main className={styles.wrapper}>
        <Suspense>
          <AuthActionContent />
        </Suspense>
      </main>
    </>
  );
}
