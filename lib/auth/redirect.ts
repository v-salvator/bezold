// * relative imports only: tests/unit runs this file with plain `node --test`

export const DEFAULT_REDIRECT = "/store-list";

// Only same-site paths may be used as a post-auth destination — a full URL,
// a protocol-relative "//host", or "/\host" (browsers read "\" as "/") would
// make the page an open redirect.
export function safeRedirectPath(path: string | null | undefined): string {
  if (
    !path ||
    !path.startsWith("/") ||
    path.startsWith("//") ||
    path.startsWith("/\\")
  ) {
    return DEFAULT_REDIRECT;
  }
  return path;
}

// * /verify-email remembers where to go once the account is verified
export function verifyEmailHref(redirectPath: string): string {
  const params = new URLSearchParams({ redirect: redirectPath });
  return `/verify-email?${params.toString()}`;
}
