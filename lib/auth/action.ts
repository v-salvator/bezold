// * Reads the action links in our verify / reset emails (./actionLink.ts
// * rewrites Firebase's links onto /auth/action, issue #136). Relative imports only: tests/unit
// * runs this file with plain `node --test`.
import { safeRedirectPath } from "./redirect.ts";

export const AUTH_ACTION_MODES = [
  "verifyEmail",
  "resetPassword",
  "recoverEmail",
] as const;

export type AuthActionMode = (typeof AUTH_ACTION_MODES)[number];

export interface AuthActionParams {
  mode: AuthActionMode;
  oobCode: string;
  continueUrl: string | null;
}

const isAuthActionMode = (value: string | null): value is AuthActionMode =>
  AUTH_ACTION_MODES.some((mode) => mode === value);

// * null when the link is incomplete or for a mode this site never sends
// * (email-link sign-in, email change)
export function parseActionParams(
  searchParams: URLSearchParams,
): AuthActionParams | null {
  const mode = searchParams.get("mode");
  const oobCode = searchParams.get("oobCode");
  if (!isAuthActionMode(mode) || !oobCode) return null;
  return { mode, oobCode, continueUrl: searchParams.get("continueUrl") };
}

// * Where to go once the action is done: the continue URL's path and query on
// * this site, whatever origin it names (dev emails carry localhost), or
// * `fallback` when it is missing or could lead off-site.
export function nextPath(continueUrl: string | null, fallback: string): string {
  if (!continueUrl) return fallback;
  let parsed: URL;
  try {
    parsed = new URL(continueUrl);
  } catch {
    return fallback;
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return fallback;
  }
  const path = `${parsed.pathname}${parsed.search}${parsed.hash}`;
  const safePath = safeRedirectPath(path);
  return safePath === path ? path : fallback;
}
