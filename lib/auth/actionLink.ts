// * Firebase won't let this project change its email action URL
// * (EMAIL_TEMPLATE_UPDATE_NOT_ALLOWED, issue #136), so the Admin SDK's links
// * still point at bezold.firebaseapp.com. We send the verify / reset emails
// * ourselves and rewrite each link to our own /auth/action page.
// * Relative imports only: tests/unit runs this file with plain `node --test`.
import { parseActionParams } from "./action.ts";

const trimSlash = (url: string) => url.replace(/\/$/, "");

// * null when Firebase's link has no usable mode or oobCode
export function ownActionLink(
  firebaseLink: string,
  appUrl: string,
): string | null {
  let parsed: URL;
  try {
    parsed = new URL(firebaseLink);
  } catch {
    return null;
  }
  const action = parseActionParams(parsed.searchParams);
  if (!action) return null;

  const params = new URLSearchParams({
    mode: action.mode,
    oobCode: action.oobCode,
  });
  if (action.continueUrl) params.set("continueUrl", action.continueUrl);
  params.set("lang", "zh-TW");
  return `${trimSlash(appUrl)}/auth/action?${params.toString()}`;
}

// * Per address and email type: one send a minute, at most this many a day
export const AUTH_EMAIL_COOLDOWN_MS = 60 * 1000;
export const AUTH_EMAIL_DAILY_LIMIT = 10;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface AuthEmailSendState {
  lastSentAt: number; // * ms
  windowStart: number; // * ms, start of the current 24 h window
  count: number; // * sends in the current window
}

// * "ok" with the state to store after sending, or why it's refused
export function nextSendState(
  previous: AuthEmailSendState | null,
  now: number,
):
  | { ok: true; state: AuthEmailSendState }
  | { ok: false; reason: "cooldown" | "daily_limit" } {
  if (!previous) {
    return { ok: true, state: { lastSentAt: now, windowStart: now, count: 1 } };
  }
  if (now - previous.lastSentAt < AUTH_EMAIL_COOLDOWN_MS) {
    return { ok: false, reason: "cooldown" };
  }
  const windowExpired = now - previous.windowStart >= DAY_MS;
  if (!windowExpired && previous.count >= AUTH_EMAIL_DAILY_LIMIT) {
    return { ok: false, reason: "daily_limit" };
  }
  return {
    ok: true,
    state: windowExpired
      ? { lastSentAt: now, windowStart: now, count: 1 }
      : {
          lastSentAt: now,
          windowStart: previous.windowStart,
          count: previous.count + 1,
        },
  };
}

// * loose on purpose: Firebase is the real check, this only stops junk early
export const looksLikeEmail = (value: string) =>
  value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
