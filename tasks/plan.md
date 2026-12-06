# Implementation Plan: 刊登費 conversions in GA4 and Google Ads

Spec: [`SPEC.md`](../SPEC.md) · Tasks: [`tasks/todo.md`](todo.md)

## Overview

Send a GA4 `purchase` from the server, through the Measurement Protocol, when a 刊登費 payment becomes paid. Send `begin_checkout` from `/pay` just before the hand-off to ECPay. `/pay` also reports the browser's GA `client_id` and `session_id` for each checkout attempt, so the server-side `purchase` is attributed to the seller's visit or ad click. Google Ads imports `purchase` from GA4; that is console work for the owner, not code.

## Architecture decisions

- **One pure module, `lib/analytics/measurementProtocol.ts`.** It builds the payload, validates the IDs and picks the checkout client. It has no SDK imports, so `node --test` can load it with relative imports, like `lib/payment/emailTemplates.ts`.
- **Exactly once uses the `paidEmailSentAt` pattern:** a transaction claims `purchaseEventSentAt`, and a failed send releases the claim. There is no new mechanism.
- **The IDs are stored per `MerchantTradeNo`** (`checkoutClients` map on the payment). A seller who opened `/pay` on a computer and then on a phone gets credited to the device that actually paid.
- **`sendBeacon` for the ID report.** It survives the page navigating to ECPay, so `/pay` doesn't wait on a round trip. The only wait is getting the IDs from gtag, capped at 1.5 s.
- **Dev posts to `/debug/mp/collect`**, chosen by `isDevEnvironment()`. Dev and prod share one measurement ID, so this keeps dev payments out of GA4 reports.
- **No rules change.** `payments` is already Admin-SDK only, and the new route writes through the Admin SDK.

## Dependency graph

```
Task 1  measurementProtocol.ts + LISTING_FEE_ANALYTICS_ITEM (pure, tested)
   ├── Task 2  /pay: begin_checkout + checkout-client route + checkoutClients
   │      └── Task 3  purchase on paid (notify + admin sync), uses checkoutClients
   └──────────────┘
Task 4  docs (analytics-events.md, CLAUDE.md)
```

## Task list

### Phase 1: Foundation

- [x] Task 1: Measurement Protocol helpers and tests

### Phase 2: Checkout and purchase

- [ ] Task 2: `/pay` sends `begin_checkout` and reports the GA IDs per checkout
- [ ] Task 3: Server sends `purchase` once when a payment becomes paid

### Checkpoint: end to end on stage

- [ ] Stage card payment through ngrok → dev log shows `/debug/mp/collect` with no validation messages; replay sends nothing; `begin_checkout` in DebugView

### Phase 3: Docs and PR

- [ ] Task 4: Analytics docs and env var note
- [ ] Open the PR (no before/after screenshots: nothing visible changes)

### Checkpoint: complete

- [ ] All spec success criteria met that can be checked before deploy; the owner's console setup is listed in the PR

## Risks and mitigations

| Risk                                                                   | Impact | Mitigation                                                                                                       |
| ---------------------------------------------------------------------- | ------ | ---------------------------------------------------------------------------------------------------------------- |
| Tracking delays or breaks checkout                                     | High   | 1.5 s cap; every analytics step in `try`, then submit; manual check with analytics blocked                       |
| Slow GA4 call makes ECPay retry (10 s limit)                           | High   | 3 s `AbortSignal.timeout`, never throws; runs after the Firestore transaction like the email                     |
| `gtag("get")` unavailable or never calls back under Firebase Analytics | Medium | Timeout falls through; `purchase` still sent with a generated `client_id`; verified in the browser during Task 2 |
| `/mp/collect` answers 2xx even for bad payloads                        | Medium | Dev uses `/debug/mp/collect` and logs `validationMessages`; unit tests pin the payload shape                     |
| Dev hits pollute prod GA4                                              | Medium | Dev only posts to the validation endpoint                                                                        |
| Attribution weak for ATM / 超商                                        | Low    | Documented in the spec; revenue still counts                                                                     |

## Open questions

None blocking. See the spec's Open questions.
