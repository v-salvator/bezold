import { NextRequest, NextResponse } from "next/server";
import { adminAuth } from "@/firebase/server";
import {
  authEmailAppUrl,
  reserveAuthEmailSend,
  sendAuthEmail,
} from "@/firebase/serverUtils/authEmail";
import { safeRedirectPath, verifyEmailHref } from "@/lib/auth/redirect";

export const dynamic = "force-dynamic";

// * Sends the signed-in member's verification email through Brevo, with a
// * link to our own /auth/action page (issue #136). Any 5xx tells the client
// * to fall back to Firebase's own email.
export async function POST(request: NextRequest) {
  const idToken = request.headers.get("authorization")?.replace("Bearer ", "");
  if (!idToken) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  let decoded;
  try {
    decoded = await adminAuth.verifyIdToken(idToken);
  } catch {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (decoded.email_verified) {
    return NextResponse.json({ error: "already_verified" }, { status: 409 });
  }
  const email = decoded.email;
  if (!email) {
    return NextResponse.json({ error: "no_email" }, { status: 400 });
  }

  const appUrl = authEmailAppUrl();
  if (!appUrl) {
    return NextResponse.json({ error: "email_unavailable" }, { status: 503 });
  }

  const body = await request.json().catch(() => null);
  const redirectPath = safeRedirectPath(
    typeof body?.redirectPath === "string" ? body.redirectPath : null,
  );

  const reserved = await reserveAuthEmailSend(email, "verifyEmail");
  if (reserved !== "ok") {
    return NextResponse.json({ error: reserved }, { status: 429 });
  }

  try {
    const firebaseLink = await adminAuth.generateEmailVerificationLink(email, {
      url: new URL(verifyEmailHref(redirectPath), appUrl).toString(),
    });
    await sendAuthEmail({ type: "verifyEmail", email, firebaseLink, appUrl });
  } catch (error) {
    console.error("verification email failed", error);
    return NextResponse.json({ error: "email_failed" }, { status: 502 });
  }
  return NextResponse.json({ ok: true });
}
