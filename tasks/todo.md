# Tasks: 付費刊登來源追蹤 — GA4 user_id, 刊登來源問題, /auth/action (issue #136)

Spec: [`SPEC.md`](../SPEC.md) · Plan: [`tasks/plan.md`](plan.md)

Every task ends with: prettier on changed files, `npm run build`, lint (`npx eslint --no-eslintrc -c .eslintrc.json --ext .ts,.tsx app components constant types utils hooks lib firebase`), `npm run test:unit`, the user's review, then a local commit. Nothing is pushed until the user says so. Before writing anything to Firestore, confirm `.env.development` has `NEXT_PUBLIC_ENV_VERSION=dev`.

## Setup

- [x] Branch at `main` (`39424ba`)
- [x] `nvm use`; dev server on :3000 reads `mockStore`

## Phase 1: `ga-user-id`

### T1: `user_id` on the server-side purchase

**Description:** The Measurement Protocol `purchase` carries the payer's uid, so GA4 can join it to the browser that signed up.

**Acceptance criteria:**

- [x] `buildPurchasePayload` accepts optional `userId`; sets top-level `user_id` only when given
- [x] `sendListingFeePurchaseEvent` passes `payment.uid`

**Verification:**

- [x] `npm run test:unit`: new cases in `tests/unit/measurementProtocol.test.ts` (with and without `userId`)

**Dependencies:** None

**Files:** `lib/analytics/measurementProtocol.ts`, `lib/payment/purchaseEvent.ts`, `tests/unit/measurementProtocol.test.ts`

**Scope:** S

### T2: `user_id` in the browser

**Description:** One listener sets GA4 `user_id` to the Firebase uid on sign-in and clears it on sign-out.

**Acceptance criteria:**

- [x] `components/AnalyticsUserId.tsx`: `onIdTokenChanged` → `setUserId(client, uid ?? null)`, no-op when `getAnalyticsClient()` is `null`; unsubscribes on unmount
- [x] Mounted once in `app/layout.tsx` beside `AnalyticsTracker`
- [x] `docs/analytics-events.md`: "User ID" section (what is sent, never PII, known limits, GA4 reporting identity 「混合」)

**Verification:**

- [ ] Localhost + GA4 DebugView: events after sign-in carry `user_id`; after sign-out they don't — signed-out checked (no `user_id` config); signed-in needs a test account (pending)
- [x] Build and lint pass

**Dependencies:** None

**Files:** `components/AnalyticsUserId.tsx`, `app/layout.tsx`, `docs/analytics-events.md`

**Scope:** S

### Checkpoint A: `ga-user-id`

- [ ] Unit tests, build, lint pass
- [ ] DebugView evidence shown to the user
- [ ] User review → commit

## Phase 2: `acquisition-source`

### T3: Data model and rules

**Description:** Define the seven options and the two optional `Store` fields, and let sellers write them on create only.

**Acceptance criteria:**

- [x] `constant/acquisitionSource.ts`: `ACQUISITION_SOURCES` (value + label, spec order), `AcquisitionSource` type, `acquisitionSourceLabel(value)`, `ACQUISITION_SOURCE_OTHER_MAX` (100)
- [x] `types/Store.ts`: `acquisitionSource?`, `acquisitionSourceOther?` on `Store` and `StoreDoc`
- [x] `firestore.rules`: both keys in `sellFormKeys()`; `isNewSellerListing()` checks the value list and `size() <= 100` when present; not in `ownerEditableKeys()`

**Verification:**

- [x] `npm run test:rules`: `assertSucceeds` for the exact physical and digital /sell payloads with the fields; `assertFails` for an unknown value, 101-character other text, and an owner update that sets `acquisitionSource`

**Dependencies:** None

**Files:** `constant/acquisitionSource.ts`, `types/Store.ts`, `firestore.rules`, `tests/rules/stores.test.ts`

**Scope:** M

### T4: The question on /sell

**Description:** Required 「您從哪裡知道 Bezold？」 select (+ 其他 text) before 「送出刊登」, written with the new listing.

**Acceptance criteria:**

- [x] New field component in `components/storeForm/` (select styled like the existing selects; text input appears for 其他)
- [x] Validation — source required, other text required and ≤ 100 when `other` — lives in `utils/acquisitionSource.ts` (unit-tested, `tests/unit/acquisitionSource.test.ts`) instead of `formTypes.ts`, which the /my-listings edit form shares
- [x] `SellForm.tsx`: field rendered for physical and digital; payload adds `acquisitionSource` and trimmed `acquisitionSourceOther` (`""` unless `other`); `store_listing_submit` gets `acquisition_source`
- [x] `docs/analytics-events.md`: `acquisition_source` param documented

**Verification:**

- [ ] (pending: needs a signed-in test account) Localhost (dev data): submit blocked without a source and with empty 其他; a physical and a digital submit each write both fields to `mockStore`
- [ ] (pending: needs a signed-in test account) Screenshot of the field, desktop and 375 px

**Dependencies:** T3

**Files:** `components/storeForm/AcquisitionSourceField.tsx`, `components/storeForm/formTypes.ts`, `app/(new)/sell/_components/SellForm.tsx`, `docs/analytics-events.md`

**Scope:** M

### T5: Keep it private, export it, let admins edit it

**Description:** The fields never reach public payloads, appear in the admin CSV, and are editable on the admin edit page.

**Acceptance criteria:**

- [x] `omitSellerContact()` deletes both fields; the public `/api/stores/highlight` endpoint (no callers, returned whole docs) now goes through it too
- [x] `utils/storeCsv.ts`: `acquisitionSource` (label) and `acquisitionSourceOther` (`freeText: true`) after `userInfo.createTime`; empty cells when absent
- [x] Admin edit page: antd `Select` + `Input` like the rest of that page (the storeForm component needs the `(new)` design tokens); saved with conditional spreading (no `undefined` to `updateDoc`)

**Verification:**

- [x] `npm run test:unit`: `tests/unit/storeCsv.test.ts` — label, formula escaping, empty for old listings
- [ ] (pending: needs a listing with a source) Public `/store/[id]` page source contains neither field name
- [ ] (pending: needs an admin sign-in) Admin edit on a dev listing changes the source and saves

**Dependencies:** T3, T4 (field component)

**Files:** `utils/store.ts`, `utils/storeCsv.ts`, `tests/unit/storeCsv.test.ts`, `app/admin/store/edit/[storeId]/page.tsx`

**Scope:** M

### Checkpoint B: `acquisition-source`

- [ ] Rules + unit tests, build, lint pass
- [ ] Evidence shown: /sell screenshots, Firestore doc, CSV row, admin edit save
- [ ] User review → commit
- [ ] Reminder for the user: deploy rules (`npx firebase deploy --only firestore:rules,firestore:indexes,storage --project bezold`) before or with the merge

## Phase 3: `auth-action`

### T6: Link parsing and analytics block

**Description:** Pure helpers that read Firebase's action params and turn `continueUrl` into a safe same-site path; GA4 off on the page.

**Acceptance criteria:**

- [x] `lib/auth/action.ts` (relative imports only): `parseActionParams(searchParams)` → `{ mode, oobCode } | null`; `nextPath(continueUrl, fallback)` → path + query through the same rules as `safeRedirectPath()`
- [x] `/auth/action` added to `ANALYTICS_BLOCKED_PATHS` in `firebase/client.ts`

**Verification:**

- [x] `npm run test:unit`: new `tests/unit/authAction.test.ts` — same-origin URL keeps path + query; `https://evil.example/x`, `//evil`, `javascript:`, garbage and missing → fallback

**Dependencies:** None

**Files:** `lib/auth/action.ts`, `tests/unit/authAction.test.ts`, `firebase/client.ts`

**Scope:** S

### T7: `/auth/action` page and verifyEmail

**Description:** The branded page; `verifyEmail` applies the code and hands off to `/verify-email`; every failure shows a zh-TW error card.

**Acceptance criteria:**

- [x] `app/(new)/auth/action/page.tsx`: `AuthNav` + centred card like `/login` and `/verify-email` (not the full site shell), `robots: noindex`, content in `<Suspense>`
- [x] `AuthActionContent.tsx` + module CSS: loading spinner; `verifyEmail` → `applyActionCode` → `router.replace(nextPath(continueUrl, "/verify-email"))`
- [x] Error card for expired / invalid / disabled / missing params / unknown mode; verifyEmail errors link to `/verify-email`

**Verification:**

- [ ] (pending: needs a real verification email) Real verification link rewritten to `localhost:3000/auth/action`: signed in → `/verify-email` success → redirect; signed out → 「請登入以繼續」
- [x] Same link again → error card (checked with a fake code: Firebase answers 400, the card shows; no gtag on the page)
- [x] Screenshots desktop and 375 px

**Dependencies:** T6

**Files:** `app/(new)/auth/action/page.tsx`, `app/(new)/auth/action/_components/AuthActionContent.tsx`, `app/(new)/auth/action/_components/AuthActionContent.module.css`

**Scope:** M

### T8: resetPassword and recoverEmail

**Description:** Our own new-password form and the recover-email result, so the custom action URL covers every Firebase email.

**Acceptance criteria:**

- [x] `resetPassword`: `verifyPasswordResetCode` on load → form (email shown, new password + confirm, min 6, match) → `confirmPasswordReset` → `router.replace(nextPath(continueUrl, "/login?reset=done"))`; errors link to `/login`
- [x] `recoverEmail`: `checkActionCode` → `applyActionCode` → 「信箱已還原為 {email}」 with links to `/login`
- [x] Sub-components at the bottom of `AuthActionContent.tsx` unless it gets hard to read

**Verification:**

- [ ] (pending: needs a real reset email) Real reset link rewritten to localhost: new password set, login with it works, lands on `/login?reset=done` banner
- [ ] Mismatched / short password shows inline errors (pending: needs a valid code); reused link shows the error card (checked with a fake code, also for recoverEmail)
- [ ] (pending: needs a valid code) Screenshots of the reset form, desktop and 375 px

**Dependencies:** T7

**Files:** `app/(new)/auth/action/_components/AuthActionContent.tsx`, `app/(new)/auth/action/_components/AuthActionContent.module.css`

**Scope:** M

### Checkpoint C: `auth-action`

- [ ] Unit tests, build, lint pass
- [ ] Evidence shown for all flows above
- [ ] User review → commit

## Phase 4: Wrap-up

### T9: Docs and final verification

**Description:** Document the console step and run everything once more before the PR.

**Acceptance criteria:**

- [ ] `docs/analytics-events.md` (or a short note in `CLAUDE.md` → Environment): the custom action URL `https://bezold.com.tw/auth/action`, set in Firebase Console only after deploy
- [ ] `SPEC.md` success criteria ticked or noted
- [ ] Full `npm run build`, lint, `npm run test:unit`, `npm run test:rules`

**Verification:**

- [ ] All commands green; user review → commit
- [ ] On the user's go-ahead: push, open the PR with before/after screenshots (/sell field, new `/auth/action` page)

**Dependencies:** T1–T8

**Files:** `docs/analytics-events.md`, `SPEC.md`

**Scope:** S

## After merge (the user)

- [ ] Deploy rules
- [ ] Check `https://bezold.com.tw/auth/action` loads (shows the missing-params card)
- [ ] Firebase Console → Authentication → Templates → 自訂動作網址 = `https://bezold.com.tw/auth/action`
- [ ] Fresh signup: email link has no `firebaseapp.com`
- [ ] Comment on #136: root cause is the email links; item 4 is replaced by the custom action URL
