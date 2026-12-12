# Spec: 付費刊登來源追蹤 — GA4 user_id, 刊登來源問題, 自有 /auth/action 頁 (issue #136)

Status: approved (2026-12-12). Ships as **one PR**. Tracks [v-salvator/bezold#136](https://github.com/v-salvator/bezold/issues/136), items 1–3 as re-scoped in this session.

The previous spec (付款上架 redesign, 2026-12-08) has shipped (#135); it lives in git history.

## Objective

GA4 credits most paid listings to `bezold.firebaseapp.com / referral`, so marketing cannot tell which channel brings paying sellers, and Google Ads imports 0 purchases.

**Root cause (differs from the issue's guess).** Login is email + password only (`signInWithEmailAndPassword`) and never leaves bezold.com.tw. What passes through `bezold.firebaseapp.com` is the link in Firebase's emails (verify email, reset password): `bezold.firebaseapp.com/__/auth/action?...` → 「繼續」 → `bezold.com.tw/verify-email`. Two failure modes:

- **Same browser:** the hop starts a new session with source `bezold.firebaseapp.com`, overwriting `google / cpc`. Marketing's 「不需要的參照連結網址」 (2026-12-10) already fixes this one in GA4.
- **Other browser:** a seller signs up in LINE's in-app browser, opens the email in Gmail, and the link opens in Safari, which has no `_ga` cookie. GA4 sees a brand-new user whose first source is firebaseapp. Nothing in GA4 settings can fix this.

Changing `authDomain` (the issue's item 4) would do nothing: it only matters for `signInWithRedirect` / `signInWithPopup`, which the site does not use.

Three independent modules fix this:

| Module id            | Responsibility                                                                                    | Depends on |
| -------------------- | ------------------------------------------------------------------------------------------------- | ---------- |
| `ga-user-id`         | Send the Firebase uid as GA4 `user_id` in the browser and on the server-side `purchase`           | —          |
| `acquisition-source` | Required 「您從哪裡知道 Bezold？」 on /sell, stored on the listing, exported in the admin CSV     | —          |
| `auth-action`        | Branded `/auth/action` page that handles Firebase email links on bezold.com.tw, replacing the hop | —          |

Build order: `ga-user-id` → `acquisition-source` → `auth-action` (the last needs a Firebase Console change by the user after deploy).

### User stories

- **Marketing:** for every new listing I can read in the CSV which channel the seller says brought them, whatever GA4 recorded.
- **Marketing:** a seller who signed up in one browser and paid in another appears in GA4 as one user (User-ID reporting identity).
- **Seller:** the link in my verification or reset-password email opens a Bezold page, not a firebaseapp.com page, and lands me where I was going.

---

## Module `ga-user-id`

### Behaviour

- **Browser.** One listener on `onIdTokenChanged(auth, …)` calls `setUserId(analytics, user.uid)` when signed in and `setUserId(analytics, null)` on sign-out. Mounted once in the root layout next to `AnalyticsTracker`; skipped where `getAnalyticsClient()` returns `null` (SSR, unsupported browsers, `/listing-check`). Every gtag hit after that carries `user_id`, including `begin_checkout` and `page_view`.
- **Server.** `buildPurchasePayload` takes an optional `userId` and sets the top-level Measurement Protocol `user_id`. `sendListingFeePurchaseEvent` passes `payment.uid`.
- Only the Firebase uid is sent. Never email, phone, name or any other field.

### Known limits (documented, not fixed)

- ~~Auth restores asynchronously, so the first `page_view` of a page load can go out before `user_id` is set.~~ Fixed during verification: most navigations here are full page loads, so `AnalyticsTracker` now waits for `auth.authStateReady()` and sets `user_id` before each `page_view`.
- Stitching needs the seller to be signed in on both browsers at some point. In the LINE → Safari case they are: signed up in LINE, then logged in on Safari.
- Session-scoped source of the purchase session can still read `(direct)`; user-scoped reports (first user source) join up.

### Files

- `components/AnalyticsUserId.tsx` (new) — the listener; renders `null`.
- `app/layout.tsx` — mount it.
- `lib/analytics/measurementProtocol.ts` — `userId` param.
- `lib/payment/purchaseEvent.ts` — pass `payment.uid`.
- `tests/unit/measurementProtocol.test.ts` — payload has `user_id` when given, none when not.
- `docs/analytics-events.md` — new "User ID" section; the GA4 console note that reporting identity should be 「混合」 (Blended).

### Success criteria

- [x] Signed in on localhost, GA4 DebugView shows `user_id` = uid on events after sign-in; after sign-out, new events have no `user_id`.
- [x] Unit test: `buildPurchasePayload({ userId: "u1", … }).user_id === "u1"`; omitted when `userId` is absent.
- [ ] Dev `purchase` validation log (`[ga4] purchase … validated`) shows no validation messages with `user_id` set.

---

## Module `acquisition-source`

### Data

Two new optional fields on `Store` / `StoreDoc` (absent on listings created before this ships):

```ts
acquisitionSource?: AcquisitionSource; // * 「您從哪裡知道 Bezold？」, set once on /sell
acquisitionSourceOther?: string; // * free text when acquisitionSource is "other", else ""
```

`constant/acquisitionSource.ts` holds the options, in this order:

| Value           | Label              |
| --------------- | ------------------ |
| `google_search` | Google 搜尋        |
| `google_ads`    | Google 廣告        |
| `threads`       | Threads            |
| `facebook`      | Facebook           |
| `friend`        | 朋友介紹           |
| `ai_tool`       | ChatGPT 或 AI 工具 |
| `other`         | 其他               |

### Behaviour

- **/sell (physical and digital).** A new required `<select>` 「您從哪裡知道 Bezold？」 after the contact section, before 「送出刊登」, styled like the existing selects in `components/storeForm`. Choosing 其他 reveals a required text input (max 100 characters). Validation errors use the form's existing error pattern.
- **Asked on every listing**, not stored on the user. No prefill.
- **Write.** The create payload adds `acquisitionSource` and `acquisitionSourceOther` (`""` unless `other`; trimmed).
- **Not editable by the seller** after submit: not in `/my-listings` edit, not in `ownerEditableKeys()`.
- **Admin create form:** not shown (admin-made listings have no source).
- **Admin edit form:** shown as an editable select + text, written with conditional spreading so `undefined` never reaches `updateDoc`.
- **Never public.** `omitSellerContact()` deletes both fields; `storeToCard()` does not add them.
- **CSV.** Two columns after `userInfo.createTime`: `acquisitionSource` (the Chinese label, empty when absent) and `acquisitionSourceOther` (`freeText: true`).
- **GA4.** `store_listing_submit` gains an `acquisition_source` param (the value, e.g. `threads`). Documented in `docs/analytics-events.md`.

### Rules

- `sellFormKeys()` adds `acquisitionSource`, `acquisitionSourceOther`.
- `isNewSellerListing()` requires, when present: `acquisitionSource in [the seven values]`, `acquisitionSourceOther is string && size() <= 100`. The fields stay optional in rules (old clients mid-deploy, admin-made listings); the form enforces required.

### Files

`types/Store.ts`, `constant/acquisitionSource.ts` (new), `components/storeForm/formTypes.ts` (state + validation), a new field component in `components/storeForm/`, `app/(new)/sell/_components/SellForm.tsx`, `app/admin/store/edit/[storeId]/page.tsx`, `utils/store.ts` (`omitSellerContact`), `utils/storeCsv.ts`, `firestore.rules`, `tests/rules/stores.test.ts`, `tests/unit/storeCsv.test.ts`, `docs/analytics-events.md`.

### Success criteria

- [x] /sell cannot submit without a source; 其他 cannot submit with empty text.
- [x] A submitted listing in `mockStore` has both fields; a non-`other` choice stores `acquisitionSourceOther: ""`.
- [x] Rules: `assertSucceeds` for the exact /sell payload with the new fields (physical and digital); `assertFails` for an unknown value and for 101-character other text; an owner update touching `acquisitionSource` fails.
- [x] CSV unit test: label in `acquisitionSource`, formula-escaped `acquisitionSourceOther`, empty cells for old listings.
- [x] Public store page payload (RSC) contains neither field.
- [x] Admin edit can change the source and save without `undefined` errors.

---

## Module `auth-action`

### Behaviour

`/auth/action` (under `app/(new)/`, page shell with `LaunchBanner` / `SiteNav` / `SiteFooter`, a centred `Card` like `/verify-email`). Firebase appends `mode`, `oobCode`, `apiKey`, `continueUrl`, `lang`.

- **`continueUrl` is never followed as given.** Take its path + query and run it through `safeRedirectPath()` on the current origin. Missing or unparsable → mode default below.
- **`mode=verifyEmail`:** `applyActionCode(auth, oobCode)` on load, then `router.replace(next)` (default `/verify-email`). `/verify-email` already handles signed-in (reload, success, redirect) and signed-out (「請登入以繼續」) states and fires `email_verified`; this page fires no event of its own, so nothing is counted twice.
- **`mode=resetPassword`:** `verifyPasswordResetCode` on load → form showing the email, new password + confirm (min 6 characters, same as signup) → `confirmPasswordReset` → `router.replace(next)` (default `/login?reset=done`, which already shows its banner).
- **`mode=recoverEmail`:** `checkActionCode` → `applyActionCode` → 「信箱已還原為 {email}」 with a link to /login and a suggestion to reset the password.
- **Errors** (`auth/expired-action-code`, `auth/invalid-action-code`, `auth/user-disabled`, missing params, unknown mode) → branded zh-TW error card. verifyEmail: link to `/verify-email` to resend. resetPassword: link to `/login` (忘記密碼). Others: link home.
- `auth.languageCode = "zh-TW"` as elsewhere.
- `robots: noindex`. Added to `ANALYTICS_BLOCKED_PATHS` so the `oobCode` in the URL never reaches GA4; the page it redirects to records the visit.

### Rollout (order matters)

1. Merge and deploy; `/auth/action` is live but unused.
2. **The user** sets Firebase Console → Authentication → Templates → 編輯範本 → 自訂動作網址 = `https://www.bezold.com.tw/auth/action`. The setting is per project, so it also applies to dev (dev emails' links point at prod `/auth/action`, which works because it is the same Firebase project).
3. Emails sent before step 2 keep their firebaseapp.com links, which keep working.

Before step 2, test locally by taking a real email link and replacing `https://bezold.firebaseapp.com/__/auth/action` with `http://localhost:3000/auth/action`.

### Files

`app/(new)/auth/action/page.tsx`, `app/(new)/auth/action/_components/AuthActionContent.tsx` (+ module CSS), possibly a small `lib/auth/action.ts` for continueUrl parsing (unit-tested in `tests/unit/`). `docs/` note on the console setting.

### Success criteria

- [x] Verification link (rewritten to localhost) verifies the account and lands on `/verify-email` → success → redirect target.
- [ ] Same link opened in a signed-out browser lands on 「請登入以繼續」, and login then works as verified.
- [x] Reset-password link sets a new password; login with it works; lands on `/login?reset=done`.
- [x] Reused or expired link shows the error card, no crash.
- [x] `continueUrl=https://evil.example/x` lands on `/x` on this site, never off-site; `//host` and `/\host` paths fall back to the default (unit test).
- [ ] After the console change (user, post-deploy): a fresh signup's email link has no `firebaseapp.com`; GA4 Realtime shows no new `bezold.firebaseapp.com` referral from it.

---

## Tech stack

Next.js 14 App Router · TypeScript · Firebase JS SDK (`firebase/auth`: `applyActionCode`, `checkActionCode`, `verifyPasswordResetCode`, `confirmPasswordReset`; `firebase/analytics`: `setUserId`) · CSS Modules + Tailwind · GA4 Measurement Protocol. No new dependencies.

## Commands

```bash
nvm use
npm run dev                 # localhost:3000
npm run test:unit           # tests/unit (node --test)
npm run test:rules          # emulators, Java 21
npx eslint --no-eslintrc -c .eslintrc.json --ext .ts,.tsx app components constant types utils hooks lib firebase
npx prettier --write <changed files>
npm run build
```

## Project structure

- `components/` — `AnalyticsUserId.tsx` (site-wide, not route-specific).
- `components/storeForm/` — the source field (shared by /sell and admin edit).
- `constant/acquisitionSource.ts` — options table (static lookup → `constant/`).
- `app/(new)/auth/action/` — the action page.
- `lib/analytics/`, `lib/auth/` — pure helpers; unit-testable ones use relative imports only.
- `tests/unit/`, `tests/rules/` — tests.

## Code style

Follows CLAUDE.md: CSS Modules for paint, Tailwind for layout, never both on one element; `cn()` for conditional classes; readable names (`event`, not `e`); prettier on every touched file. Example of the intended shape:

```ts
// * the Firebase uid is the only identifier GA4 ever gets
export default function AnalyticsUserId() {
  useEffect(() => {
    const unsubscribe = onIdTokenChanged(auth, async (firebaseUser) => {
      const client = await getAnalyticsClient();
      if (!client) return;
      setUserId(client, firebaseUser?.uid ?? null);
    });
    return unsubscribe;
  }, []);
  return null;
}
```

## Testing strategy

- **Unit** (`npm run test:unit`): MP payload `user_id`; CSV columns; `continueUrl` → safe path.
- **Rules** (`npm run test:rules`): the exact new /sell payloads succeed; bad values and owner edits fail.
- **Manual in the browser** (localhost, `NEXT_PUBLIC_ENV_VERSION=dev`): /sell validation and write; admin edit; `/auth/action` all three modes with rewritten links; GA4 DebugView for `user_id`.
- No component test runner exists; none added.

## Boundaries

- **Always:** prettier + lint + unit + rules tests before each commit; mirror the exact client payload in rules tests; `""` never `undefined` for Firestore writes; check `.env.development` is dev before writing data.
- **Ask first:** deploying rules (the user runs `npx firebase deploy --only firestore:rules,firestore:indexes,storage --project bezold`); anything in the Firebase or GA4 console; renaming GA4 item ids; pushing or opening the PR.
- **Never:** send email, phone or name to GA4; follow `continueUrl` off-site; expose the source fields in public payloads; hit prod crons or prod data; `--force` on deploy; commit `.env*`.

## Out of scope

- Renaming `purchase` item ids (`listing_fee` → `listing_500` etc.) and investigating the NT$3,500 `(unassigned imported)` test order (issue item 3 remainder).
- Landing page anchors `/acceleration#basic…`, `/sell#bundle` (issue item 5).
- Changing `authDomain`.

## Implementation notes (2026-12-12, `/build auto`)

Where the build differs from the text above:

- **Source validation** lives in `utils/acquisitionSource.ts` (unit-tested), not `formTypes.ts`, which the /my-listings edit form shares.
- **Admin edit** uses antd `Select` / `Input` like the rest of that page; the storeForm field needs the `(new)` design tokens.
- **`/auth/action`** uses `AuthNav` + a centred card like `/login` and `/verify-email`, not the full site shell.
- **Also fixed:** `/api/stores/highlight` (public, no callers) returned whole store docs and now goes through `omitSellerContact()`; `getAnalyticsClient()` shares one init promise (two callers on page load threw `analytics/already-initialized`); `safeRedirectPath()` moved to `lib/auth/redirect.ts` and refuses `/\host`.
- **Verified in the browser 2026-12-13** (signed in as the admin account, dev data): `user_id` on hits, /sell validation and write (test listing `mockStore/cMBvHvYSUz9V1YFWOxyn`), no source on the public page or API, admin edit. Verify link (real email, test account): `/auth/action` → `/verify-email` 「信箱驗證完成」 → `/store-list`, one `email_verified`, no `page_view` for `/auth/action`; the spent link shows the error card. Reset link (real email, test account): form shows the account, short and mismatched passwords are refused, saving lands on `/login?reset=done`, and the new password logs in.

## Decisions (were open questions)

1. `/auth/action` is in `ANALYTICS_BLOCKED_PATHS`: the `oobCode` token never reaches GA4; the page it redirects to records the visit.
2. The privacy page is not changed: it already covers 分析使用行為, and only a pseudonymous uid is sent.
