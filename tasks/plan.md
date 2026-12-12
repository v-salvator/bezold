# Implementation Plan: 付費刊登來源追蹤 — GA4 user_id, 刊登來源問題, /auth/action (issue #136)

Spec: [`SPEC.md`](../SPEC.md) · Tasks: [`tasks/todo.md`](todo.md)

## Overview

Three independent modules from the spec, one PR, built smallest first: `ga-user-id`, then `acquisition-source`, then `auth-action`. Each task leaves the site working; each module ends in a checkpoint the user reviews before the next one starts.

The branch is at `main` (`39424ba`, #135 merged), so no sync is needed before starting.

## Architecture Decisions

- **`user_id` from one site-wide listener.** A tiny `AnalyticsUserId` component next to `AnalyticsTracker` in the root layout, rather than wiring `setUserId` into `NavAuthStatus` or `SellForm`. Rationale: one place sets and clears it, every page gets it, and analytics stays out of UI components.
- **Server `purchase` takes the uid from the payment, not the browser.** `payment.uid` is already on the doc, so `user_id` is right even when the checkout-client beacon was lost.
- **Source question is a shared form field.** It lives in `components/storeForm/` because /sell and the admin edit page both render it; options and labels in `constant/acquisitionSource.ts` (static lookup → `constant/`).
- **Rules keep the fields optional, the form makes them required.** Old cached clients mid-deploy and admin-made listings must still create; rules only validate values when present.
- **`/auth/action` hands verifyEmail off to `/verify-email`.** That page already handles signed-in and signed-out states and fires `email_verified`, so the new page has no verification UI and no second event.
- **`continueUrl` parsing is a pure helper** (`lib/auth/action.ts`, relative imports only) so the open-redirect guard is unit-tested.

## Dependency Graph

```
ga-user-id
  T1 MP payload user_id ──┐
  T2 browser listener ────┴── Checkpoint A

acquisition-source
  T3 constant + types + rules (+ rules tests)
    ├── T4 /sell field + payload + GA param
    └── T5 public strip + CSV + admin edit ── Checkpoint B

auth-action
  T6 continueUrl helper + analytics block
    └── T7 page shell + verifyEmail + errors
          └── T8 resetPassword + recoverEmail ── Checkpoint C

T9 docs pass + final verification
```

The three modules share no files except `docs/analytics-events.md` (T2, T4) and `firebase/client.ts` (T6), so their order is free; smallest first keeps early review cheap.

## Task List

### Phase 1: `ga-user-id`

- T1 — `buildPurchasePayload` gets `userId`; `sendListingFeePurchaseEvent` passes `payment.uid`. (S)
- T2 — `components/AnalyticsUserId.tsx` in `app/layout.tsx`; docs "User ID" section. (S)

### Checkpoint A

- Unit tests pass; GA4 DebugView shows `user_id` after sign-in on localhost and none after sign-out; user review.

### Phase 2: `acquisition-source`

- T3 — Options constant, `Store`/`StoreDoc` fields, `sellFormKeys()` + value checks, rules tests. (M)
- T4 — Field component, form state + validation, /sell payload, `acquisition_source` on `store_listing_submit`. (M)
- T5 — `omitSellerContact()` strips both fields, CSV columns + unit test, admin edit field with conditional spreading. (M)

### Checkpoint B

- Rules + unit tests pass; a dev /sell submit (physical and digital) writes the fields; admin edit saves; CSV shows the label; public store payload has neither field; user review.
- **User runs the rules deploy** after merge (see Risks).

### Phase 3: `auth-action`

- T6 — `lib/auth/action.ts` (`parseActionParams`, `nextPath(continueUrl, fallback)`) + unit tests; `/auth/action` added to `ANALYTICS_BLOCKED_PATHS`. (S)
- T7 — `app/(new)/auth/action` page shell, verifyEmail mode, error card, `noindex`. (M)
- T8 — resetPassword form and recoverEmail result. (M)

### Checkpoint C

- With real email links rewritten to `localhost:3000/auth/action`: verify (signed in and signed out), reset password, reused link; user review.

### Phase 4: wrap-up

- T9 — Docs pass (analytics events, console setting for the action URL), full build/lint/tests, PR description with before/after screenshots for /sell and the new page. (S)

## Risks and Mitigations

| Risk                                                               | Impact                                                              | Mitigation                                                                                                                                                                                              |
| ------------------------------------------------------------------ | ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rules deployed before the app (or after)                           | /sell create fails with `permission-denied`, or new fields rejected | Fields are optional in rules; deploy rules first, then merge — either order still creates. The user runs the deploy.                                                                                    |
| Custom action URL set before `/auth/action` is live                | Every verification and reset link 404s                              | Rollout order in the spec: deploy, check the page, then the user changes the console.                                                                                                                   |
| Dev action links go to prod `/auth/action` once the console is set | Dev testing lands on prod                                           | Same Firebase project, so it works; for local testing rewrite the host by hand.                                                                                                                         |
| `setUserId` called before analytics is ready                       | `user_id` missing on early hits                                     | Listener awaits `getAnalyticsClient()`; documented as a known limit.                                                                                                                                    |
| Email link scanners open `/auth/action` first                      | verifyEmail code spent by the scanner                               | Harmless for verifyEmail (address gets verified; the user's click shows the expired card with a link to `/verify-email`, which reads 已驗證). Reset only verifies the code on load, so it is not spent. |
| `acquisitionSource` leaking into the RSC payload                   | Marketing data public                                               | Strip in `omitSellerContact()`; verify in the page source at Checkpoint B.                                                                                                                              |

## Parallelization

One branch, one PR, sequential tasks. The modules are independent, but each is small and they touch `docs/analytics-events.md` in common, so parallel sessions would cost more in merging than they save.

## Open Questions

None. The spec's two open questions were decided (analytics off on `/auth/action`; privacy page unchanged).
