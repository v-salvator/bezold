import { sendEmailVerification } from "firebase/auth";
import type { User as FirebaseUser } from "firebase/auth";
import { auth, trackEvent } from "@/firebase/client";
import {
  DEFAULT_REDIRECT,
  safeRedirectPath,
  verifyEmailHref,
} from "./redirect";

export { DEFAULT_REDIRECT, safeRedirectPath, verifyEmailHref };

// * Email-verification helpers shared by every surface that sends or checks the
// * verification link (/verify-email, the signup flows, the listing gates).

export const RESEND_COOLDOWN_SECONDS = 60;

// Firebase error codes → zh-TW copy for sending the verification email.
export const VERIFY_ERRORS: Record<string, string> = {
  "auth/too-many-requests": "寄送次數過多，請稍後再試",
  "auth/network-request-failed": "網路連線異常，請再試一次",
};

interface SendVerificationOptions {
  redirectPath?: string;
  trigger: "signup" | "resend";
  // Which surface sent it — signup() source on signup, the current page on
  // resend. Analytics only.
  source: string;
}

// Sends (or re-sends) the verification email. Our server sends it through
// Brevo with a link to /auth/action (Firebase won't let this project change
// its action URL, issue #136); if the server can't, Firebase sends its own,
// whose link passes through bezold.firebaseapp.com. Either way the user ends
// on /verify-email, which then forwards to `redirectPath`.
export async function sendVerification(
  user: FirebaseUser,
  { redirectPath = DEFAULT_REDIRECT, trigger, source }: SendVerificationOptions,
): Promise<void> {
  const safePath = safeRedirectPath(redirectPath);
  const delivery = await sendThroughServer(user, safePath);
  if (delivery === "already_verified") return;
  if (delivery === "fallback") {
    auth.languageCode = "zh-TW";
    const continueUrl = new URL(
      verifyEmailHref(safePath),
      window.location.origin,
    );
    await sendEmailVerification(user, { url: continueUrl.toString() });
  }
  trackEvent("verification_email_sent", {
    trigger,
    entry_point: source,
    delivery: delivery === "fallback" ? "firebase" : "bezold",
  });
}

// "fallback" whenever the server didn't send: not configured, Brevo failed,
// or the request itself failed
async function sendThroughServer(
  user: FirebaseUser,
  redirectPath: string,
): Promise<"sent" | "already_verified" | "fallback"> {
  let response: Response;
  try {
    const idToken = await user.getIdToken();
    response = await fetch("/api/auth/verification-email", {
      method: "POST",
      headers: {
        authorization: `Bearer ${idToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ redirectPath }),
    });
  } catch {
    return "fallback";
  }
  if (response.ok) return "sent";
  if (response.status === 409) return "already_verified";
  if (response.status === 429) throw authEmailError("auth/too-many-requests");
  return "fallback";
}

// Same shape as Firebase's errors, so callers map them with one table
export const authEmailError = (code: string) =>
  Object.assign(new Error(code), { code });

// user.emailVerified and the ID token's email_verified claim both stay stale
// until refreshed. reload() updates the former; getIdToken(true) mints a token
// with the new claim (what the API checks) and fires onIdTokenChanged, which
// is how every listening component learns about the change.
export async function refreshVerification(
  user: FirebaseUser,
): Promise<boolean> {
  await user.reload();
  await user.getIdToken(true);
  return user.emailVerified;
}
