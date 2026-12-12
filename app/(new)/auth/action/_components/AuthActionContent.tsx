"use client";

import { useEffect, useRef, useState } from "react";
import NextLink from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  applyActionCode,
  checkActionCode,
  confirmPasswordReset,
  verifyPasswordResetCode,
} from "firebase/auth";
import Button from "@/components/refactored/Button";
import Card from "@/components/refactored/Card";
import FormField from "@/components/refactored/FormField";
import { auth } from "@/firebase/client";
import {
  type AuthActionMode,
  nextPath,
  parseActionParams,
} from "@/lib/auth/action";
import styles from "./AuthActionContent.module.css";

// Firebase error codes → zh-TW copy for a link that cannot be used.
const ACTION_ERRORS: Record<string, string> = {
  "auth/expired-action-code": "這個連結已過期。",
  "auth/invalid-action-code": "這個連結無效，或已經使用過了。",
  "auth/user-disabled": "這個帳號已被停用。",
  "auth/user-not-found": "找不到這個連結對應的帳號。",
  "auth/network-request-failed": "網路連線異常，請重新整理再試一次。",
};

const errorMessage = (error: unknown) =>
  ACTION_ERRORS[(error as { code?: string }).code ?? ""] ??
  "發生未知錯誤，請稍後再試。";

// * Firebase's own minimum (auth/weak-password below that)
const PASSWORD_MIN_LENGTH = 6;

type ViewState =
  | { kind: "working" }
  | { kind: "failed"; mode: AuthActionMode | null; message: string }
  | { kind: "resetForm"; email: string; oobCode: string; next: string }
  | { kind: "recovered"; email: string };

export default function AuthActionContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [view, setView] = useState<ViewState>({ kind: "working" });
  // * an action code works once: never apply it twice (React strict mode
  // * runs effects twice in dev)
  const startedRef = useRef(false);

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;

    const params = parseActionParams(new URLSearchParams(searchParams));
    if (!params) {
      setView({
        kind: "failed",
        mode: null,
        message: "連結不完整，請從信件中重新點一次。",
      });
      return;
    }

    const { mode, oobCode, continueUrl } = params;
    if (mode === "verifyEmail") {
      // * /verify-email takes it from here: it refreshes a signed-in
      // * session, shows 「信箱驗證完成」 and fires email_verified, or asks a
      // * signed-out visitor to log in
      applyActionCode(auth, oobCode)
        .then(() => router.replace(nextPath(continueUrl, "/verify-email")))
        .catch((error) =>
          setView({ kind: "failed", mode, message: errorMessage(error) }),
        );
      return;
    }

    if (mode === "resetPassword") {
      // * only checks the code: it is spent when the new password is saved,
      // * so a mail scanner opening the link first does no harm
      verifyPasswordResetCode(auth, oobCode)
        .then((email) =>
          setView({
            kind: "resetForm",
            email,
            oobCode,
            next: nextPath(continueUrl, "/login?reset=done"),
          }),
        )
        .catch((error) =>
          setView({ kind: "failed", mode, message: errorMessage(error) }),
        );
      return;
    }

    // * recoverEmail: someone changed the account's email; this link puts the
    // * old one back
    checkActionCode(auth, oobCode)
      .then(async (info) => {
        await applyActionCode(auth, oobCode);
        setView({ kind: "recovered", email: info.data.email ?? "" });
      })
      .catch((error) =>
        setView({ kind: "failed", mode, message: errorMessage(error) }),
      );
  }, [router, searchParams]);

  if (view.kind === "failed") {
    return <FailedCard mode={view.mode} message={view.message} />;
  }
  if (view.kind === "resetForm") {
    return (
      <ResetPasswordForm
        email={view.email}
        oobCode={view.oobCode}
        onDone={() => router.replace(view.next)}
        onLinkFailed={(message) =>
          setView({ kind: "failed", mode: "resetPassword", message })
        }
      />
    );
  }
  if (view.kind === "recovered") {
    return <RecoveredCard email={view.email} />;
  }
  return <div className={styles.spinner} aria-label="處理中" />;
}

function ResetPasswordForm({
  email,
  oobCode,
  onDone,
  onLinkFailed,
}: {
  email: string;
  oobCode: string;
  onDone: () => void;
  onLinkFailed: (message: string) => void;
}) {
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (password.length < PASSWORD_MIN_LENGTH) {
      setError(`密碼請至少使用 ${PASSWORD_MIN_LENGTH} 個字元`);
      return;
    }
    if (password !== confirmation) {
      setError("兩次輸入的密碼不一致");
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await confirmPasswordReset(auth, oobCode, password);
      onDone();
    } catch (caught) {
      const code = (caught as { code?: string }).code ?? "";
      if (code === "auth/weak-password") {
        setError(`密碼強度不足，請至少使用 ${PASSWORD_MIN_LENGTH} 個字元`);
      } else if (code === "auth/network-request-failed") {
        setError("網路連線異常，請再試一次");
      } else {
        // * expired or used while the form was open
        onLinkFailed(errorMessage(caught));
        return;
      }
      setSaving(false);
    }
  }

  return (
    <Card className="w-full max-w-[440px]">
      <form className={styles.form} onSubmit={handleSubmit}>
        <div className={styles.formHeading}>
          <h1 className={styles.heading}>設定新密碼</h1>
          <p className={styles.text}>帳號：{email}</p>
        </div>
        <FormField
          id="newPassword"
          label="新密碼"
          type="password"
          placeholder={`至少 ${PASSWORD_MIN_LENGTH} 個字元`}
          autoComplete="new-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
        <FormField
          id="confirmPassword"
          label="再輸入一次"
          type="password"
          autoComplete="new-password"
          value={confirmation}
          onChange={(event) => setConfirmation(event.target.value)}
        />
        {error && (
          <p className={styles.errorMsg} role="alert">
            {error}
          </p>
        )}
        <Button type="submit" className="w-full" disabled={saving}>
          {saving ? "儲存中..." : "儲存新密碼"}
        </Button>
      </form>
    </Card>
  );
}

function RecoveredCard({ email }: { email: string }) {
  return (
    <Card className="w-full max-w-[440px]">
      <div className={styles.result}>
        <h1 className={styles.heading}>信箱已還原</h1>
        <p className={styles.text} role="status">
          {email
            ? `帳號的電子信箱已還原為 ${email}。`
            : "帳號的電子信箱已還原。"}
          如果信箱不是你本人變更的，建議到登入頁按「忘記密碼」重設密碼。
        </p>
        <NextLink href="/login" className={styles.fullLink}>
          <Button className="w-full">前往登入</Button>
        </NextLink>
      </div>
    </Card>
  );
}

// * what a visitor can do next, per kind of link
const FAILED_COPY: Record<
  AuthActionMode | "unknown",
  { heading: string; hint: string; cta: string; href: string }
> = {
  verifyEmail: {
    heading: "驗證連結無法使用",
    hint: "如果已經驗證過，直接登入即可；尚未驗證的話，可以重新寄送驗證信。",
    cta: "重新寄送驗證信",
    href: "/verify-email",
  },
  resetPassword: {
    heading: "重設密碼連結無法使用",
    hint: "請到登入頁按「忘記密碼」，重新寄送重設密碼信。",
    cta: "前往登入",
    href: "/login",
  },
  recoverEmail: {
    heading: "連結無法使用",
    hint: "如果需要協助，請與 Bezold 聯絡。",
    cta: "前往登入",
    href: "/login",
  },
  unknown: {
    heading: "連結無法使用",
    hint: "請確認是否點了信件中最新的連結。",
    cta: "回到首頁",
    href: "/",
  },
};

function FailedCard({
  mode,
  message,
}: {
  mode: AuthActionMode | null;
  message: string;
}) {
  const { heading, hint, cta, href } = FAILED_COPY[mode ?? "unknown"];
  return (
    <Card className="w-full max-w-[440px]">
      <div className={styles.result}>
        <div className={styles.failBadge} aria-hidden="true">
          !
        </div>
        <h1 className={styles.heading}>{heading}</h1>
        <p className={styles.text} role="alert">
          {message}
          {hint}
        </p>
        <NextLink href={href} className={styles.fullLink}>
          <Button className="w-full">{cta}</Button>
        </NextLink>
      </div>
    </Card>
  );
}
