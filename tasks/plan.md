# Implementation Plan: 付款上架 redesign — /sell pay step, /my-listings card, 刊登＋加速包 bundle

Spec: [`SPEC.md`](../SPEC.md) · Tasks: [`tasks/todo.md`](todo.md)

## Overview

Four modules from the spec, one PR, built in dependency order: `bundle-checkout` (server first, since the riskiest part is money), `seller-stats`, then the two screens that use them, `sell-pay-step` and `listing-card`. Each task ends in a working site: until the new screens land, the old /sell success screen and /my-listings card keep working with the NT$500 plan.

The branch was fast-forwarded to `main` at `bf2a499` (GA4 purchase event, #133) before planning, so the plan covers the GA4 `begin_checkout` / `purchase` code too.

## Architecture Decisions

- **Plan lives on the payment, amount never changes.** `PaymentDoc.plan` picks the amount once, on the server. Switching plans supersedes the open payment instead of editing it, so an ECPay page already open at the old amount can never fail the `TradeAmt` check. Rationale: ECPay can still complete an order the seller started minutes earlier.
- **Cross-payment duplicate check in `applyEcpayResult`.** A paid result for a listing already settled by a different payment goes to `duplicatePaid` and leaves the store alone. Needed for superseded orders; it also fixes today's overwrite gap.
- **`acceleration` is a fact, the dates are derived.** The store records that 熱門加速包 was bought; start = later of `approvedTime` and `paidAt`, end = start + 30 days, computed by one helper used by admin and seller UIs. No cron, no extra writes at approval.
- **Pure logic in `utils/` with unit tests** (`planAmount`, bundle item name, buyer matching, completeness, acceleration window), so the screens stay thin and the rules are tested without a browser.
- **One owner-only endpoint for the pay step's numbers** (`listing-insights`), cached 10 minutes per store. Site stats alone could be server-rendered, but the matched-buyer count needs the new store, so one call serves both.
- **Shared plan picker.** /sell and the unpaid /my-listings card show the same two plans, so `PlanChoice` goes to `components/refactored/`.
- **Old components retire last.** `ListingFeeCallout` stays for the pre-submit form; `ListingFeeStatus` is deleted only when the new card replaces it.

## Dependency Graph

```
constants + pure helpers (T1)
   └── data model + payment transitions (T2)
          ├── checkout API, /pay, GA4 items (T3) ── pay button + QR dialog (T4)
          ├── paid email (T5)
          └── admin badge + reject warning (T6)
buyer matching (T7) ── listing-insights endpoint (T8)
PlanChoice primitive (T9) ← T4
   ├── /sell PayStep physical (T10, T11) ← T8
   │      └── /sell PayStep digital (T12)
   └── /my-listings card (T15, T16) ← completeness (T13), edit anchors (T14)
docs + PR (T17)
```

T7–T8 do not depend on T1–T6 and could run in parallel; in one session they run in order.

## Task List

Full tasks with acceptance criteria are in [`tasks/todo.md`](todo.md).

### Phase 1: `bundle-checkout`

- [x] T1: Plan constants and pure helpers
- [x] T2: Data model and payment transitions
- [x] T3: Checkout API, /pay and GA4 items take a plan
- [x] T4: Pay button and QR dialog take a plan
- [x] T5: Paid email for the bundle
- [x] T6: Admin 加速包 badge and reject warning

### Checkpoint A: payments

- [ ] Unit, rules, build, lint pass; NT$500 still pays end to end on stage; a bundle paid from the browser console marks the listing and shows the admin badge

### Phase 2: `seller-stats`

- [x] T7: Buyer matching helper
- [x] T8: `listing-insights` endpoint and hook

### Phase 3: `sell-pay-step`

- [x] T9: `PlanChoice` primitive
- [x] T10: PayStep physical — header, buyers, preview, stats band
- [x] T11: PayStep physical — plans, 等待成本, photos, checkout; wire into SellForm
- [x] T12: PayStep digital

### Checkpoint B: /sell

- [ ] Both plans pay from /sell on stage (desktop QR and 375 px) — owner sign-in needed; digital gate and screens checked with fixtures

### Phase 4: `listing-card`

- [x] T13: Completeness helper
- [x] T14: Edit form field anchors
- [x] T15: ListingCard head, steps, badge and footer
- [x] T16: ListingCard panels — checklist, pay, live

### Checkpoint C: /my-listings

- [ ] Every state renders at desktop and 375 px (checked with fixtures); bundle pays from the card — owner sign-in needed

### Phase 5: Finish

- [ ] T17: Docs, before/after screenshots, PR

## Risks and Mitigations

| Risk                                                                  | Impact    | Mitigation                                                                                                                    |
| --------------------------------------------------------------------- | --------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Bundle `ItemName` rejected by ECPay (`#`, length, WAF words)          | High      | T1 unit tests on the builder; Checkpoint A pays a bundle on stage with a symbol-heavy store name                              |
| A superseded order is paid after the other plan                       | High      | T2 transition + unit-level cases; Checkpoint A replays it with stage ATM 模擬付款                                             |
| GA4 purchase double-counts or reports the wrong value for a bundle    | Med       | `planAnalyticsItems` unit test; `duplicate_paid` sends no purchase; dev validation endpoint at Checkpoint A                   |
| Scanning all buyer-club users gets slow                               | Low today | 10-minute cache; single-field query; revisit past ~5,000 members (spec assumption 3)                                          |
| `ListingCard` rebuild regresses mark-sold or the sold feedback dialog | Med       | Keep `SoldFeedbackDialog` and the sold flow untouched; Checkpoint C walks through mark-sold                                   |
| Dev data points at real people                                        | Med       | Emails only to `FOLLOW_UP_TEST_RECIPIENT`; check `.env.development` has `NEXT_PUBLIC_ENV_VERSION=dev` before running anything |
| /terms or /faq describe only the NT$500 fee                           | Low       | Open question below; T17 changes copy only if the user says so                                                                |

## Open Questions

- Should `/terms` and `/faq` mention the 刊登＋加速包 bundle and its manual refund, or is the /sell screen enough? (Asked before T17; no copy changes without a yes.)
