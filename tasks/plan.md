# Implementation Plan: 刊登費 NT$500 through ECPay AIO + payment emails

Spec: [`SPEC.md`](../SPEC.md) · Tasks: [`tasks/todo.md`](todo.md)

## Overview

Sellers pay a one-time NT$500 per listing (listings created from 2026-12-01, Taiwan time). Payment goes through ECPay AIO; ECPay's server notification marks the listing paid; admins only approve paid or waived listings. Two emails go with it: 付款成功信, and 未付款提醒信 (automatically once on day 3, plus by hand from admin).

## Architecture Decisions

- **Riskiest path first.** The ECPay round trip (CheckMacValue, auto-submit form, notification through a tunnel) is built and proven on stage before any UI. If it fails, everything else waits.
- **One payment doc per listing attempt, many `MerchantTradeNo`s.** `/pay/{paymentId}` mints a new trade number on every visit, so links in the dialog, QR and reminder emails never go stale.
- **Server-only writes.** `listingFee` and `listingFeeReminder` on the store, and the whole `payments` collection, are written only by the Admin SDK (or an admin for 免付款). No seller-side rule change; rules tests prove sellers cannot write them.
- **Hide payment fields from public pages.** `omitSellerContact()` also drops `listingFee` and `listingFeeReminder` (an ATM account number must never reach a public payload).
- **Reminder query without a new index.** The cron reads stores with `createTime >= LISTING_FEE_START` (single-field range) and filters status, fee and reminder state in code. Volume is small (only listings since 12/1). This replaces the composite index the spec allowed for; SPEC.md is updated to match.
- **Email layout shared.** The follow-up email's building blocks move to `lib/email/layout.ts` with no visual change, then both payment emails use them. Like the existing templates, these files avoid `@/` imports so a plain `node` script can render and send them.
- **Two PRs.**
  - **PR 1 (Phases 1–3):** payments, seller UI, admin gate, backfill.
  - **PR 2 (Phase 4):** the two emails and the reminder cron.

  PR 1 alone is enough to start charging. Per the project's workflow, each task ends with a review and a local commit; nothing is pushed until the user says so.

## Dependency Graph

```
lib/ecpay (CMV, params, sanitize)          constant/payment, types/payment, COLLECTIONS.PAYMENT
          └──────────────┬─────────────────────────┘
                 serverUtils/payment (create/reuse, transitions)
          ┌──────────────┼───────────────────┬───────────────────────┐
 /api/payments/       /pay/[id] page     notify + payment-info    admin sync (QueryTradeInfo)
 listing-fee              │                    │                        │
          └───────┬───────┘                    │                        │
   seller UI (/my-listings, QR dialog, /sell)  │        admin gate + 免付款 + backfill
                                               │
                         email layout ── 付款成功信 (notify/sync) ── 提醒信 (admin route, cron)
```

## Task List

### Phase 1: ECPay round trip on stage (PR 1)

- [x] Task 1: ECPay core library
- [x] Task 2: Payment records and the start-checkout API
- [x] Task 3: `/pay/{paymentId}` reaches ECPay's stage payment page
- [x] Task 4: ReturnURL notify marks the listing paid
- [x] Task 5: PaymentInfoURL records ATM/超商 codes
- [x] Task 6: Rules tests and hiding payment fields from public pages

### Checkpoint A: card and ATM payments work end to end on stage; rules tests pass; user review

### Phase 2: Seller experience (PR 1)

- [ ] Task 7: Fee status and pay button on /my-listings
- [ ] Task 8: Desktop QR dialog and the QR image route
- [ ] Task 9: /sell fee note and success-screen CTA
- [ ] Task 10: Fee wording on /terms and /faq

### Checkpoint B: a seller can pay from every entry point on mobile and desktop; user review

### Phase 3: Admin and launch (PR 1)

- [ ] Task 11: Admin fee status, approve gate and 免付款
- [ ] Task 12: Admin 重新查詢付款 (QueryTradeInfo)
- [ ] Task 13: Backfill script for listings before 12/1
- [ ] Task 14: Docs, full stage run, PR 1

### Checkpoint C: PR 1 reviewed and merged; owner sets prod env vars, deploys, runs the backfill, makes one real payment

### Phase 4: Emails (PR 2)

- [ ] Task 15: Move the shared email layout out of the follow-up templates
- [ ] Task 16: 付款成功信
- [ ] Task 17: 未付款提醒信 and the admin 寄送付款提醒 button
- [ ] Task 18: Daily reminder cron
- [ ] Task 19: Docs, stage run, PR 2

### Checkpoint D: both emails checked in Gmail; cron dry run correct; PR 2 merged; owner turns on `FEE_REMINDER_ENABLED`

## Risks and Mitigations

| Risk                                                                               | Impact | Mitigation                                                                                                                                                                  |
| ---------------------------------------------------------------------------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ECPay says not to put ReturnURL behind a CDN; Vercel serves through its edge       | High   | Prove it in the prod smoke test (Checkpoint C). Admin 重新查詢付款 covers missed notifications either way                                                                   |
| CheckMacValue encoding mismatch (Node `encodeURIComponent` vs .NET-style encoding) | High   | Task 1 checks against ECPay's official test vectors before anything calls ECPay                                                                                             |
| Listings created between 12/1 and the PR 1 deploy cannot pay yet                   | Med    | Launch Note in the spec: admins hold or waive them; ship PR 1 before PR 2                                                                                                   |
| Notify route exceeds ECPay's 10 s limit (cold start + transaction + email)         | Med    | Reply only after the write; email in PR 2 is sent after the transaction with a short Brevo timeout, and its failure never changes the reply                                 |
| Seller pays twice (two tabs, or after a reminder)                                  | Med    | Start-checkout refuses paid listings; `/pay` shows 「已付款」 for a paid payment; a second paid notification for a paid listing is recorded and flagged for a manual refund |
| ECPay WAF rejects an order because of a store name                                 | Low    | `sanitizeItemText()` + the odd-name stage test                                                                                                                              |
| 30-day collection cap NT$200,000 (individual seller) = 400 listings                | Low    | Watch 30日收款額度 in the backend; upgrade the seller type if close                                                                                                         |
| TWQR not activated                                                                 | Low    | `ChoosePayment=ALL` still offers card/ATM/超商; TWQR appears once the owner applies                                                                                         |

## Open Questions

None blocking. The owner's own steps (Checkpoint C): set prod ECPay env vars on Vercel, deploy, run the backfill on dev then prod, make one real NT$500 payment and refund it, and apply for TWQR whenever ready.
