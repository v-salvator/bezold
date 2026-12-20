"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Dropdown from "@/components/refactored/Dropdown";
import FormField from "@/components/refactored/FormField";
import EyeIcon from "@/app/(new)/_components/EyeIcon";
import VerifyEmailPanel from "@/app/(new)/_components/VerifyEmailPanel";
import { cityItems, amountItems } from "@/components/SearchFilter/DropDowns";
import { BUYER_CLUB_CATEGORIES } from "@/constant/buyerClub";
import { buyerConditionsError, isBuyerCityRequired } from "@/utils/buyerClub";
import {
  signup,
  AUTH_ERRORS,
  getStrength,
  isValidEmail,
  strengthColors,
  strengthLabels,
} from "@/lib/auth/signup";
import { RESEND_COOLDOWN_SECONDS } from "@/lib/auth/verification";
import { useEmailVerification } from "@/hooks/useEmailVerification";
import styles from "./BuyerClubForm.module.css";

// The buyer club signup form (買家條件 + account), shared by the store page
// popup and the /quiz result. It creates the account through signup() and
// then shows the 驗證信箱 step.
//
// The field values live in useBuyerClubFields(), called by the host, so they
// survive the form unmounting — the popup closes and reopens it within one
// page view and keeps what the visitor typed. The host renders the form
// inside a positioned box: the loading overlay covers that box and takes its
// border-radius.

const EMAIL_IN_USE = "auth/email-already-in-use";

const categoryOptions = BUYER_CLUB_CATEGORIES.map((item) => ({
  label: item.label,
  value: item.key,
}));
const cityOptions = cityItems.map((item) => ({
  label: item.label as string,
  value: item.key,
}));
const amountOptions = amountItems.map((item) => ({
  label: item.label,
  value: item.key,
}));

export function useBuyerClubFields(initial?: {
  category?: string;
  budgetKey?: string;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [emailTouched, setEmailTouched] = useState(false);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [category, setCategory] = useState(initial?.category ?? "");
  const [budgetKey, setBudgetKey] = useState(initial?.budgetKey ?? "");
  const [city, setCity] = useState("");
  const [phone, setPhone] = useState("");
  const [lineId, setLineId] = useState("");
  const [terms, setTerms] = useState(false);
  return {
    name,
    setName,
    email,
    setEmail,
    emailTouched,
    setEmailTouched,
    password,
    setPassword,
    showPassword,
    setShowPassword,
    category,
    setCategory,
    budgetKey,
    setBudgetKey,
    city,
    setCity,
    phone,
    setPhone,
    lineId,
    setLineId,
    terms,
    setTerms,
  };
}

export type BuyerClubFields = ReturnType<typeof useBuyerClubFields>;

export interface BuyerClubFormCopy {
  submit: string;
  submitLoading: string;
  /** Shown on the "check your inbox" step after signing up. */
  verifyContext: string;
}

export default function BuyerClubForm({
  fields,
  copy,
  signupSource,
  verificationSource,
  redirectPath,
  loginHref,
  headingId,
  showLoginOnEmailInUse = false,
  onSubmitStart,
  onSignedUp,
  onSubmitFailed,
  onVerifyDone,
}: {
  fields: BuyerClubFields;
  copy: BuyerClubFormCopy;
  // * sign_up / user-doc attribution, e.g. "buyer_club_popup"
  signupSource: string;
  // * verification_email_sent attribution
  verificationSource: string;
  // * where the verification link and 登入 bring the visitor back to
  redirectPath: string;
  loginHref: string;
  headingId: string;
  // * a repeat Email also gets a 登入 link right in the error message
  showLoginOnEmailInUse?: boolean;
  // * signup() signs the visitor in before it resolves: hosts that react to
  // * auth changes use these to keep the 驗證信箱 step on screen
  onSubmitStart?: () => void;
  onSignedUp?: () => void;
  onSubmitFailed?: () => void;
  // * 先逛逛, or the email was verified in another tab
  onVerifyDone: () => void;
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<{ message: string; code?: string }>();
  const [signedUp, setSignedUp] = useState<{
    verificationSent: boolean;
  } | null>(null);

  const {
    name,
    email,
    emailTouched,
    password,
    showPassword,
    category,
    budgetKey,
    city,
    phone,
    lineId,
    terms,
  } = fields;
  const cityRequired = isBuyerCityRequired(category);
  const strength = getStrength(password);
  const emailHint =
    emailTouched && email.length > 0 && !isValidEmail(email)
      ? "請輸入有效的電子信箱格式"
      : undefined;

  function fail(message: string) {
    setError({ message });
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim()) return fail("請填寫稱呼");
    if (!isValidEmail(email)) return fail("請輸入有效的電子信箱");
    if (password.length < 6) return fail("密碼請至少使用 6 個字元");
    const conditionsError = buyerConditionsError({ category, budgetKey, city });
    if (conditionsError) return fail(conditionsError);
    if (!phone.trim() && !lineId.trim())
      return fail("請至少填寫一種聯繫方式（電話或 LINE ID）");
    if (!terms) return fail("請先同意服務條款與隱私政策");

    setError(undefined);
    setLoading(true);
    onSubmitStart?.();
    try {
      const { verificationSent } = await signup({
        name,
        email,
        password,
        phone,
        lineId,
        source: signupSource,
        fromBuyerClub: true,
        buyerProfile: { category, city, budgetKey },
        // * the verification link brings the visitor back here
        redirectPath,
      });
      setSignedUp({ verificationSent });
      onSignedUp?.();
    } catch (err) {
      onSubmitFailed?.();
      const code = (err as { code?: string }).code ?? "";
      setError({
        message: AUTH_ERRORS[code] ?? "發生未知錯誤，請再試一次",
        code,
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      {loading && (
        <div className={styles.loadingOverlay}>
          <div className={styles.spinner} />
          <p className={styles.loadingText}>建立帳號中，請稍候...</p>
        </div>
      )}
      {signedUp ? (
        <VerifyStep
          verificationSource={verificationSource}
          redirectPath={redirectPath}
          verificationSent={signedUp.verificationSent}
          context={copy.verifyContext}
          headingId={headingId}
          onDone={onVerifyDone}
        />
      ) : (
        <>
          <h3 id={headingId} className={styles.formTitle}>
            建立你的買家條件
          </h3>
          <p className={styles.formSub}>填寫約 1 分鐘，標示 * 為必填。</p>

          <form className={styles.form} onSubmit={handleSubmit}>
            <div className={styles.row}>
              <FormField
                id="bc-name"
                label={<RequiredLabel>稱呼</RequiredLabel>}
                placeholder="怎麼稱呼您？"
                value={name}
                onChange={(event) => fields.setName(event.target.value)}
              />
              <div className={styles.field}>
                <span className={styles.fieldLabel}>
                  <RequiredLabel>想找的頂讓類型</RequiredLabel>
                </span>
                <Dropdown
                  label="類型"
                  options={categoryOptions}
                  value={category}
                  onChange={fields.setCategory}
                  placeholder="請選擇"
                />
              </div>
            </div>

            <div className={styles.row}>
              <div className={styles.field}>
                <span className={styles.fieldLabel}>
                  <RequiredLabel>預算範圍</RequiredLabel>
                </span>
                <Dropdown
                  label="預算"
                  options={amountOptions}
                  value={budgetKey}
                  onChange={fields.setBudgetKey}
                  placeholder="請選擇預算範圍"
                />
              </div>
              <div className={styles.field}>
                <span className={styles.fieldLabel}>
                  {cityRequired ? (
                    <RequiredLabel>希望地區（縣市）</RequiredLabel>
                  ) : (
                    // * digital assets have no location — "" = 不限地區
                    "希望地區（縣市，選填）"
                  )}
                </span>
                <Dropdown
                  label="地區"
                  options={cityOptions}
                  value={city}
                  onChange={fields.setCity}
                  placeholder="請選擇"
                />
              </div>
            </div>

            <div>
              <span className={styles.fieldLabel}>
                <RequiredLabel>聯繫方式</RequiredLabel>
                <span className={styles.hintNote}>
                  電話與 LINE ID 至少填一項
                </span>
              </span>
              <div className={styles.row}>
                <FormField
                  id="bc-phone"
                  label="電話"
                  type="text"
                  placeholder="例：0912345678"
                  autoComplete="tel"
                  value={phone}
                  onChange={(event) => fields.setPhone(event.target.value)}
                />
                <FormField
                  id="bc-line"
                  label="LINE ID"
                  placeholder="您的 LINE ID"
                  value={lineId}
                  onChange={(event) => fields.setLineId(event.target.value)}
                />
              </div>
            </div>

            <div className={styles.divider} />

            <div className={styles.row}>
              <FormField
                id="bc-email"
                label={<RequiredLabel>登入電子信箱</RequiredLabel>}
                type="email"
                placeholder="your@email.com"
                autoComplete="email"
                value={email}
                onChange={(event) => fields.setEmail(event.target.value)}
                onBlur={() => fields.setEmailTouched(true)}
                hint={emailHint}
              />
              <FormField
                id="bc-password"
                label={<RequiredLabel>設定密碼</RequiredLabel>}
                type={showPassword ? "text" : "password"}
                placeholder="至少 6 個字元"
                autoComplete="new-password"
                value={password}
                onChange={(event) => fields.setPassword(event.target.value)}
                suffix={
                  <button
                    className={styles.eyeBtn}
                    type="button"
                    aria-label={showPassword ? "隱藏密碼" : "顯示密碼"}
                    onClick={() =>
                      fields.setShowPassword((previous) => !previous)
                    }
                  >
                    <EyeIcon visible={showPassword} />
                  </button>
                }
              />
            </div>

            {password.length > 0 && (
              <div className={styles.strengthRow}>
                <div className={styles.strengthBar}>
                  {[0, 1, 2, 3].map((index) => (
                    <span
                      key={index}
                      className={styles.strengthSegment}
                      style={{
                        background:
                          index < strength
                            ? strengthColors[strength]
                            : undefined,
                      }}
                    />
                  ))}
                </div>
                <span
                  className={styles.strengthLabel}
                  style={{ color: strengthColors[strength] }}
                >
                  {strengthLabels[strength]}
                </span>
              </div>
            )}

            <label className={styles.checkboxRow}>
              <input
                className={styles.checkbox}
                type="checkbox"
                checked={terms}
                onChange={(event) => fields.setTerms(event.target.checked)}
              />
              <span>
                我同意{" "}
                <Link
                  className={styles.termsLink}
                  href="/terms"
                  target="_blank"
                >
                  服務條款
                </Link>{" "}
                與{" "}
                <Link
                  className={styles.termsLink}
                  href="/privacy"
                  target="_blank"
                >
                  隱私政策
                </Link>
              </span>
            </label>

            {error && (
              <p className={styles.errorMsg}>
                {error.message}
                {showLoginOnEmailInUse && error.code === EMAIL_IN_USE && (
                  <>
                    {" "}
                    <Link className={styles.loginLink} href={loginHref}>
                      登入
                    </Link>
                  </>
                )}
              </p>
            )}

            <button type="submit" className={styles.submit} disabled={loading}>
              {loading ? copy.submitLoading : copy.submit}
            </button>

            <p className={styles.loginHint}>
              已經有帳號？{" "}
              <Link className={styles.loginLink} href={loginHref}>
                由此登入
              </Link>
            </p>
          </form>
        </>
      )}
    </>
  );
}

function VerifyStep({
  verificationSource,
  redirectPath,
  verificationSent,
  context,
  headingId,
  onDone,
}: {
  verificationSource: string;
  redirectPath: string;
  verificationSent: boolean;
  context: string;
  headingId: string;
  onDone: () => void;
}) {
  const verification = useEmailVerification({
    source: verificationSource,
    redirectPath,
    initialCooldown: verificationSent ? RESEND_COOLDOWN_SECONDS : 0,
  });
  const { isVerified } = verification;

  // Verified in another tab while this step is open — nothing left to do
  // here.
  useEffect(() => {
    if (isVerified) onDone();
  }, [isVerified, onDone]);

  return (
    <VerifyEmailPanel
      verification={verification}
      title="差一步就完成"
      context={context}
      headingId={headingId}
    >
      <button type="button" className={styles.browseBtn} onClick={onDone}>
        先逛逛
      </button>
    </VerifyEmailPanel>
  );
}

function RequiredLabel({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children} <span className={styles.required}>*</span>
    </>
  );
}
