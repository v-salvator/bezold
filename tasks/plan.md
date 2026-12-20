# Implementation Plan: 後台「刊登來源」頁 ＋ 退款紀錄 (issue #144)

Spec: [`SPEC.md`](../SPEC.md) · Tasks: [`tasks/todo.md`](todo.md)

## Overview

Two modules from the approved spec, one PR each:

- **PR 1, `listing-sources`**: the 刊登來源 report, its API and CSV, plus the Store List 付款 sort/filter. Target: live before 2026-12-22.
- **PR 2, `payment-refunds`**: record, edit and delete refunds from the Store List drawer.

The report reads `PaymentDoc.refunds` from day one, so PR 2 needs no report change: once refunds exist, the numbers follow.

Each task leaves the admin working. Each PR ends in a checkpoint the user reviews before anything is pushed. Commits stay local until that review.

## Before starting (Task 0)

- **Branch is 13 commits behind `origin/main`** (the /quiz work, #141). None of it touches admin, payment or report files. Merge `origin/main` in first. `tasks/plan.md` and `tasks/todo.md` will conflict: keep this branch's versions.
- **This worktree has no `node_modules`.** Lint and unit tests resolve the main checkout's packages, but that checkout is on an old commit, without `qrcode` or `@firebase/rules-unit-testing`, so `npm run build` fails here. Run `npm ci` in the worktree.
- **The Store List 付款 sort and filter rides in PR 1** (user, 2026-12-20). It is already built and checked in the browser; Task 0 commits it on its own, so it stays a separate, revertable commit inside the PR.

## Architecture Decisions

- **The API sends raw rows; the browser does every calculation.** `GET /api/admin/listing-sources` returns trimmed listing and payment rows. `utils/listingSources.ts` turns them into the summary, detail, reconcile line and CSV. Rationale: one fetch serves every date range, and all the rules from the spec sit in one pure file the unit tests pin.
- **The row trimming is pure too.** `toListingSourceListing(store)` and `toListingSourcePayment(payment)` live in `utils/listingSources.ts`, so a test proves `userInfo`, the seller uid and refund notes never reach the response.
- **Two single-field reads, no new index.** The reads are stores with `createTime >= LISTING_FEE_START` (the existing `findStoresCreatedSince`) and payments with `status == "paid"`, joined in memory by `storeId`. At today's volume, a few hundred docs, that's cheaper than any composite query.
- **Payment `createTime` must survive the mapping.** `mapPayment` drops `createTime`, and a payment whose listing was deleted is dated by it, so `findPaidPayments` keeps it as a `Date`.
- **CSV in the browser, reusing the store CSV's escaping.** `utils/storeCsv.ts` exports one helper (format + formula guard + escape). The new CSV calls it, and the store CSV's own output stays the same, pinned by its existing tests.
- **Refunds are a map on the payment doc, keyed by MerchantTradeNo**, written only by `POST/DELETE /api/admin/payments/refunds` in a transaction. `validateRefund()` is pure and only accepts an order already on the payment, which keeps the field-path key safe.
- **The drawer fetches orders when it opens.** `GET /api/admin/payments/refunds?storeId=…` only runs for the listing in the drawer, so the Store List page never loads every payment.

## Dependency Graph

```
types/Payment.ts (PaymentRefund, refunds) ─────────────────────┐
        │                                                      │
types/ListingSources.ts                                        │
        │                                                      │
utils/listingSources.ts (cohort, buckets, paid, summary) ◄─ T1 │
        │                                                      │
firebase/serverUtils/payment.ts findPaidPayments ──┐           │
app/api/admin/listing-sources ─────────────────────┤           │
app/admin/store/sources/page + AdminSidebar ◄──────┘  T2       │
        │                                                      │
reconcile() + data-problem alert ◄──────────────────── T3      │
        │                                                      │
paidListingRows() + CSV (+ storeCsv helper) ◄───────── T4      │
                                                               │
──────── PR 1 checkpoint ────────                              │
                                                               │
utils/paymentRefund.ts (paidOrders, validateRefund) ◄─ T5 ◄────┘
        │
serverUtils recordRefund + refunds route GET/POST
  + drawer 付款紀錄 row + record modal ◄────────────── T6
        │
deleteRefund + DELETE + 修改 / 刪除 + reject copy ◄─── T7
        │
──────── PR 2 checkpoint ────────
```

## Task List

Details, acceptance criteria and verification are in [`tasks/todo.md`](todo.md).

### PR 1 — `listing-sources`

- [x] Task 0: Sync with main, install, commit the 付款 sort/filter
- [x] Task 1: Report core — types and pure summary logic, with tests
- [x] Task 2: Admin sees the summary table at /admin/store/sources
- [x] Task 3: Reconcile line and paid-without-payment alert
- [ ] Task 4: Detail table and CSV export

### Checkpoint: PR 1

- [ ] Unit tests, lint, build pass; manual dev check done; user review → push and PR

### PR 2 — `payment-refunds`

- [ ] Task 5: Refund rules — `paidOrders` and `validateRefund`, with tests
- [ ] Task 6: Admin records a refund from the Store List drawer
- [ ] Task 7: Admin edits or deletes a refund; reject confirm copy

### Checkpoint: PR 2

- [ ] Unit tests, lint, build pass; refunds show on 刊登來源; user review → push and PR

## Parallelization

None worth the overhead. PR 1 is a chain (T1 → T2 → T3/T4). T5 could start any time after T1, but PR 2 shouldn't open before PR 1 merges, and both PRs touch `firebase/serverUtils/payment.ts`.

## Risks and Mitigations

| Risk                                                                              | Impact | Mitigation                                                                                                                                                                                                          |
| --------------------------------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Mock data has no **non-simulated** paid listings, so the dev page shows all zeros | Med    | In T2, count the mock payments by `simulatePaid` with a dev-only Admin SDK read (mock collections only). If none qualify, the user pays one 單刊登 and one bundle with ECPay's stage test card before the T4 check. |
| 12/22 target is two days out                                                      | Med    | PR 1 is four small tasks. PR 2 follows on its own schedule, so refunds don't delay the report.                                                                                                                      |
| ECPay's 成功交易 total may or may not subtract 退刷                               | Low    | The reconcile line shows both totals; the owner check after deploy says which one matches.                                                                                                                          |
| A refund written with a bad key breaks the payment doc                            | Med    | `validateRefund` accepts only `paidMerchantTradeNo` or a `duplicatePaid` entry; the write is a transaction that re-reads the payment.                                                                               |
| Seller contact leaks into the report response                                     | High   | The response is built only through `toListingSource*()`, and a unit test asserts no `userInfo`, `user`, `uid` or refund `note`.                                                                                     |
| `next lint` plugin conflict in worktrees                                          | Low    | Use `npx eslint --no-eslintrc -c .eslintrc.json …` (see `tasks/todo.md`).                                                                                                                                           |

## Open Questions

None.
