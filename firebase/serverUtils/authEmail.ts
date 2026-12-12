import { createHash } from "node:crypto";
import { db } from "@/firebase/server";
import { COLLECTIONS } from "@/firebase/constants";
import { sendEmail } from "@/lib/email/brevo";
import {
  nextSendState,
  ownActionLink,
  type AuthEmailSendState,
} from "@/lib/auth/actionLink";
import {
  resetPasswordContent,
  verifyEmailContent,
} from "@/lib/auth/emailTemplates";

export type AuthEmailType = "verifyEmail" | "resetPassword";

// * the doc id hashes the address so the collection holds no plain emails
const sendStateDoc = (email: string, type: AuthEmailType) =>
  db
    .collection(COLLECTIONS.AUTH_EMAIL)
    .doc(
      `${type}_${createHash("sha256").update(email.toLowerCase()).digest("hex")}`,
    );

// * Records the send before it happens, so retries can't skip the limits
export const reserveAuthEmailSend = async (
  email: string,
  type: AuthEmailType,
): Promise<"ok" | "cooldown" | "daily_limit"> => {
  const ref = sendStateDoc(email, type);
  return db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(ref);
    const previous = snapshot.exists
      ? (snapshot.data() as AuthEmailSendState)
      : null;
    const result = nextSendState(previous, Date.now());
    if (!result.ok) return result.reason;
    transaction.set(ref, result.state);
    return "ok";
  });
};

// * Brevo and the app URL are both needed; without them the client falls back
// * to Firebase's own email
export const authEmailAppUrl = () => {
  if (!process.env.BREVO_API_KEY) return null;
  return process.env.NEXT_PUBLIC_APP_URL?.trim() || null;
};

export class AuthLinkError extends Error {}

export const sendAuthEmail = async ({
  type,
  email,
  firebaseLink,
  appUrl,
}: {
  type: AuthEmailType;
  email: string;
  firebaseLink: string;
  appUrl: string;
}) => {
  const link = ownActionLink(firebaseLink, appUrl);
  if (!link) throw new AuthLinkError("Unreadable Firebase action link");
  const content =
    type === "verifyEmail"
      ? verifyEmailContent({ email, link })
      : resetPasswordContent({ email, link });
  return sendEmail({
    to: email,
    content,
    tag: type === "verifyEmail" ? "auth-verify-email" : "auth-reset-password",
  });
};
