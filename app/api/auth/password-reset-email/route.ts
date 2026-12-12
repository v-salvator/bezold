import { NextRequest, NextResponse } from "next/server";
import { adminAuth } from "@/firebase/server";
import {
  authEmailAppUrl,
  reserveAuthEmailSend,
  sendAuthEmail,
} from "@/firebase/serverUtils/authEmail";
import { looksLikeEmail } from "@/lib/auth/actionLink";

export const dynamic = "force-dynamic";

const NOT_FOUND = new Set(["auth/user-not-found", "auth/email-not-found"]);

// * Public: sends the reset-password email through Brevo, with a link to our
// * own /auth/action page (issue #136). An unknown address answers the same
// * as a known one, so the endpoint can't tell who has an account. Any 5xx
// * tells the client to fall back to Firebase's own email.
export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const email = typeof body?.email === "string" ? body.email.trim() : "";
  if (!looksLikeEmail(email)) {
    return NextResponse.json({ error: "invalid_email" }, { status: 400 });
  }

  const appUrl = authEmailAppUrl();
  if (!appUrl) {
    return NextResponse.json({ error: "email_unavailable" }, { status: 503 });
  }

  const reserved = await reserveAuthEmailSend(email, "resetPassword");
  if (reserved !== "ok") {
    return NextResponse.json({ error: reserved }, { status: 429 });
  }

  // * look the account up first: with email enumeration protection on, the
  // * link call fails with a bare auth/internal-error for unknown addresses
  try {
    await adminAuth.getUserByEmail(email);
  } catch (error) {
    const code = (error as { code?: string }).code ?? "";
    if (NOT_FOUND.has(code)) return NextResponse.json({ ok: true });
    console.error("reset lookup failed", error);
    return NextResponse.json({ error: "email_failed" }, { status: 502 });
  }

  let firebaseLink: string;
  try {
    firebaseLink = await adminAuth.generatePasswordResetLink(email, {
      url: new URL("/login?reset=done", appUrl).toString(),
    });
  } catch (error) {
    console.error("reset link failed", error);
    return NextResponse.json({ error: "email_failed" }, { status: 502 });
  }

  try {
    await sendAuthEmail({ type: "resetPassword", email, firebaseLink, appUrl });
  } catch (error) {
    console.error("reset email failed", error);
    return NextResponse.json({ error: "email_failed" }, { status: 502 });
  }
  return NextResponse.json({ ok: true });
}
