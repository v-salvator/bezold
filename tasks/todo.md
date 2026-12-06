# Tasks: 刊登費 conversions in GA4 and Google Ads

Spec: [`SPEC.md`](../SPEC.md) · Plan: [`tasks/plan.md`](plan.md)

Every task ends with: prettier on changed files, `npm run test:unit`, `npm run build`, lint (`npx eslint --no-eslintrc -c .eslintrc.json <dirs>`), then a local commit. Nothing is pushed until the PR task.

**Before Task 3's end-to-end check (owner, once):** create a GA4 Measurement Protocol API secret and put it in `.env.development` as `GA4_MP_API_SECRET`. Dev only ever sends it to the validation endpoint. Without it, Task 3 can only be checked up to "nothing is sent".

---

## Phase 1: Foundation

### Task 1: Measurement Protocol helpers and tests

**Description:** Pure helpers for building and checking GA4 Measurement Protocol hits, plus the shared analytics item for the 刊登費.

**Acceptance criteria:**

- [x] `lib/analytics/measurementProtocol.ts` exports:
  - `buildPurchasePayload({ clientId, sessionId?, paymentId, amount, paymentType })`, matching the spec's payload, with `session_id` left out when it's missing;
  - `pickCheckoutClient(checkoutClients, paidMerchantTradeNo)`, which tries the paid trade number, then the latest entry, then `null`;
  - `isValidClientId`, `isValidSessionId` and `generateClientId()`;
  - `mpEndpoint(dev)`, which gives `/debug/mp/collect` or `/mp/collect`.
- [x] `constant/payment.ts` has `LISTING_FEE_ANALYTICS_ITEM = { item_id: "listing_fee", item_name: "刊登費", price: 500, quantity: 1 }`, built from `LISTING_FEE_AMOUNT`.
- [x] `tests/unit/measurementProtocol.test.ts` covers each export, including the rejected IDs (`GA1.1.123.456`, `abc`, `""`).

**Verification:**

- [x] `npm run test:unit` passes, with the new tests included
- [x] Build succeeds

**Dependencies:** None

**Files:** `lib/analytics/measurementProtocol.ts`, `constant/payment.ts`, `tests/unit/measurementProtocol.test.ts`

**Scope:** S

---

## Phase 2: Checkout and purchase

### Task 2: `/pay` sends `begin_checkout` and reports the GA IDs per checkout

**Description:** Before `AutoSubmitForm` posts to ECPay, it gets the GA `client_id` and `session_id` (capped at 1.5 s), fires `begin_checkout`, and beacons the IDs to a new route. The route stores them on the payment under that `MerchantTradeNo`.

**Acceptance criteria:**

- [x] `types/Payment.ts`: `checkoutClients?` and `purchaseEventSentAt?` are on `PaymentDoc`; `mapPayment` strips `purchaseEventSentAt` from `Payment` (`checkoutClients` stays: Task 3 reads it, and `Payment` never leaves the server).
- [x] `firebase/serverUtils/payment.ts` has `recordCheckoutClient(paymentId, merchantTradeNo, ids)`. It returns false when the trade number isn't one of the payment's.
- [x] `POST /api/payments/[paymentId]/checkout-client`:
  - unknown payment, unknown trade number, or an invalid ID → 400, nothing written; the client ID comes from the beacon's `_ga` cookie first (Firebase's `getGoogleAnalyticsClientId` returned a different ID on a browser's first page), the body second;
  - valid → 204, and `checkoutClients.{merchantTradeNo}` is set.
- [x] `AutoSubmitForm` gets `paymentId` and `merchantTradeNo` from `page.tsx`. It fires `trackEvent("begin_checkout", { currency: "TWD", value: 500, items: [LISTING_FEE_ANALYTICS_ITEM] })`, beacons the IDs when it has a client ID, then submits. Any failure or timeout goes straight to submit, and it submits only once.

**Verification:**

- [x] Dev `/pay` → the payment doc has `checkoutClients` for the new trade number; `begin_checkout` reaches gtag's dataLayer and a `collect` hit follows (events are batched in the POST body; confirm the name in GA4 DebugView)
- [x] With analytics blocked in DevTools, `/pay` still reaches ECPay in about 1.5 s or less (measured: 2.35 s after load vs 1.25 s normally, ECPay's own load included)
- [x] `curl` checks of the route: bad trade number → 400; malformed `clientId` → 400
- [x] Unit tests, lint and build pass

**Dependencies:** Task 1

**Files:** `types/Payment.ts`, `firebase/serverUtils/payment.ts`, `app/api/payments/[paymentId]/checkout-client/route.ts`, `app/(new)/pay/[paymentId]/AutoSubmitForm.tsx`, `app/(new)/pay/[paymentId]/page.tsx`

**Scope:** M

### Task 3: Server sends `purchase` once when a payment becomes paid

**Description:** `sendListingFeePurchaseEvent(paymentId)` claims `purchaseEventSentAt`, picks the IDs, and posts the payload with a 3 s timeout, to the validation endpoint in dev. On failure it releases the claim. It is called wherever the outcome is `paid`.

**Acceptance criteria:**

- [ ] `firebase/serverUtils/payment.ts` has `claimPurchaseEvent` and `releasePurchaseEventClaim`, mirroring the paid-email pair.
- [ ] `lib/payment/purchaseEvent.ts`:
  - no `GA4_MP_API_SECRET` → returns without touching Firestore;
  - never throws;
  - in dev, logs GA4's validation answer.
- [ ] `lib/payment/ecpayCallback.ts` and `app/api/admin/payments/sync/route.ts` call it on `paid`, after the paid email.

**Verification:**

- [ ] Stage card payment through ngrok:
  - the dev log shows `[ga4]` with empty `validationMessages`;
  - the payment doc has `purchaseEventSentAt`;
  - the `client_id` matches the one Task 2 stored.
- [ ] Replaying the notification sends nothing more
- [ ] With `GA4_MP_API_SECRET` unset, the payment still goes paid, the email still goes out, and nothing is sent
- [ ] Unit tests, lint and build pass

**Dependencies:** Tasks 1, 2

**Files:** `firebase/serverUtils/payment.ts`, `lib/payment/purchaseEvent.ts`, `lib/payment/ecpayCallback.ts`, `app/api/admin/payments/sync/route.ts`

**Scope:** M

### Checkpoint: end to end on stage

- [ ] One stage payment gives one `begin_checkout` and one validated `purchase`, and the replay sends nothing
- [ ] Review with the user before docs and the PR

---

## Phase 3: Docs and PR

### Task 4: Analytics docs and env var note

**Acceptance criteria:**

- [ ] `docs/analytics-events.md`:
  - rows for `begin_checkout` (browser, `/pay`) and `purchase` (server, Measurement Protocol, with its params);
  - a short "Server-side events" note (dev → validation endpoint; `GA4_MP_API_SECRET`);
  - console setup: key event, GA4 ↔ Ads link, Ads import, auto-tagging.
- [ ] `CLAUDE.md` Environment: one sentence on `GA4_MP_API_SECRET` (server-only; unset = nothing sent; dev only validates).

**Verification:** prettier; the docs read correctly.

**Dependencies:** Task 3

**Files:** `docs/analytics-events.md`, `CLAUDE.md`

**Scope:** XS

### Open the PR

- [ ] Push `claude/ga4-purchase-event` and open the PR against `main`, with a summary, a test plan, and the owner's console steps from the spec. No before/after screenshots: nothing visible changes.

### Checkpoint: complete

- [ ] Every pre-deploy success criterion in the spec is checked; the post-deploy ones are listed in the PR as owner steps
