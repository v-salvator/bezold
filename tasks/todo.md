# Tasks: 後台「刊登來源」頁 ＋ 退款紀錄 (issue #144)

Spec: [`SPEC.md`](../SPEC.md) · Plan: [`tasks/plan.md`](plan.md)

Every task ends with prettier on the changed files, then:

```bash
npm run test:unit
npx eslint --no-eslintrc -c .eslintrc.json --ext .ts,.tsx app components constant types utils hooks lib firebase
npm run build
```

Then the user's review and a local commit. Nothing is pushed until the user says so. Before any dev-server check, confirm `.env.development` has `NEXT_PUBLIC_ENV_VERSION="dev"`. Admin pages need the user to sign in in the Browser pane.

---

## PR 1 — `listing-sources`

### Task 0: Sync with main, install, commit the 付款 sort/filter

**Description:** Get the branch to a clean, buildable base, and land the already-built Store List 付款 sort/filter as its own commit in PR 1.

**Acceptance criteria:**

- [x] The Store List 付款 sort/filter (`app/admin/store/list/page.tsx`, `constant/adminStore.ts`, `app/admin/store/_components/ListingFeeInfo.tsx`) is one commit of its own, after the user's review (it was checked in the browser on 2026-12-20)
- [x] `origin/main` is merged in; `tasks/*` conflicts resolved to this branch's versions; SPEC.md is the approved #144 spec
- [x] `npm ci` ran in the worktree, and `npm run build` passes on the untouched base

**Verification:**

- [x] `git status` is clean; against `origin/main` the branch holds only SPEC.md, `tasks/*` and the 付款 commit
- [x] `npm run test:unit` and `npm run build` pass

**Dependencies:** None · **Files:** none in the app · **Scope:** XS

---

### Task 1: Report core — types and pure summary logic, with tests

**Description:** Write the spec's Definitions as pure code: the shared `PaymentRefund` type, the API response types, the row trimmers, and the summary table's numbers. No UI yet.

**Acceptance criteria:**

- [x] `types/Payment.ts` has `PaymentRefund` and `PaymentDoc.refunds` exactly as in the spec
- [x] `utils/listingSources.ts` exports `toListingSourceListing()`, `toListingSourcePayment()`, `cohortListings(listings, range)` and `summarizeListingSources()`. The summary returns one row per `ACQUISITION_SOURCES` entry, then 未填, then 合計, with all ten columns. Runtime imports are relative only.
- [x] Refunds are already handled: full refund → submitted, not paid; partial → 實收 net, still in its plan column

**Verification:**

- [x] `tests/unit/listingSources.test.ts` covers:
  - cohort edges (drafts, waived, pre-12/1, Taiwan-day range edges, missing status);
  - buckets (each source, unknown or missing → 未填, zero rows, 合計 = sum);
  - paid matching (`listingFee.paymentId`, non-simulated; a second paid payment isn't 實收);
  - `amount` over `planAmount`, plan absent = 單刊登, full and partial refunds;
  - 付費率 / 平均客單價 / 占比 with 「—」 for a 0 divisor;
  - the trimmers drop `userInfo`, `user` and refund `note` / `recordedBy`.
- [x] `npm run test:unit` passes

**Dependencies:** Task 0

**Files:** `types/Payment.ts`, `types/ListingSources.ts` (new), `types/index.ts` (export), `utils/listingSources.ts` (new), `tests/unit/listingSources.test.ts` (new)

**Scope:** M

---

### Task 2: Admin sees the summary table at /admin/store/sources

**Description:** Build the first full path: server read, admin API, sidebar item, and a page with the date range and the summary table.

**Acceptance criteria:**

- [ ] `findPaidPayments()` returns payments with `status == "paid"` and keeps `createTime` as a `Date`. `GET /api/admin/listing-sources` is gated by `verifyAdminToken`, `force-dynamic`, and returns `{ listings, payments }` built only through the Task 1 trimmers.
- [ ] 「刊登來源」 sits under Store Management after Sold Feedback, opens `/admin/store/sources` and is highlighted there
- [ ] The page has a RangePicker (default `LISTING_FEE_START` → today, earlier days disabled), the summary table with a bold 合計 row, a loading state and an error `Alert`. Changing the range recalculates without refetching.

**Verification:**

- [ ] Dev server (mock data): signed in as admin, the table renders and one bucket's numbers match a hand count
- [ ] Without a token, or with a non-admin one, the API returns 401/403
- [ ] Risk check: count mock paid payments by `simulatePaid` (dev-only read). If none are non-simulated, ask the user to pay one 單刊登 and one bundle with the stage test card before Task 4.
- [ ] Build and lint pass

**Dependencies:** Task 1

**Files:** `firebase/serverUtils/payment.ts`, `app/api/admin/listing-sources/route.ts` (new), `app/admin/store/sources/page.tsx` (new), `components/AdminSidebar.tsx`

**Scope:** M

---

### Task 3: Reconcile line and paid-without-payment alert

**Description:** Add the ECPay check under the summary, and flag listings whose `listingFee` says paid but whose payment record doesn't back it up.

**Acceptance criteria:**

- [ ] `reconcile()` returns 實收, 已退款 (settled + duplicate orders), 待退款 duplicates with their count, deleted-listing payments with their count (dated by payment `createTime`), and both totals. Duplicates of waived listings count; simulated payments don't.
- [ ] The page renders the spec's sentence, leaving out zero parts, and adds the "range doesn't start at 12/1" caveat when it applies
- [ ] `inconsistentListings()` lists paid-tagged listings whose payment is missing or not paid; the page shows them in a warning `Alert` with links to admin edit. Simulated ones get no alert.

**Verification:**

- [ ] Unit tests: `duplicatePaid` × amount, a payment that settled nothing (listing already paid / waived), a refunded duplicate, a missing store, both totals, the inconsistency cases
- [ ] Dev server: the line shows and adds up for the default range

**Dependencies:** Task 2

**Files:** `utils/listingSources.ts`, `tests/unit/listingSources.test.ts`, `app/admin/store/sources/page.tsx`

**Scope:** S

---

### Task 4: Detail table and CSV export

**Description:** List every cohort listing with a settled order, and let marketing download it.

**Acceptance criteria:**

- [ ] `paidListingRows()` returns rows newest payment first. 付款時間 is `paymentDate`, falling back to `paidAt`. 來源 shows 「其他：…」 for 其他 and 未填 when missing. Fully refunded rows are tagged 已退款.
- [ ] The detail table has the spec's nine columns, paged at 50, with 店名 linking to `/admin/store/edit/{id}` and 來源 column filters
- [ ] 「匯出 CSV」 downloads `bezold-listing-sources-YYYYMMDD.csv` for the whole range (ignoring the column filter). It has a BOM, CRLF, Chinese headers, refund amount and date, `storeId` and `MerchantTradeNo`, and formula-guarded 店名 / 其他.
- [ ] `utils/storeCsv.ts` exports the shared cell helper, and `toStoreCsv` output is unchanged

**Verification:**

- [ ] Unit tests: row order and fallbacks, CSV bytes (BOM, CRLF, headers, guard), file name in Taiwan time; `tests/unit/storeCsv.test.ts` still passes untouched
- [ ] Dev server: the CSV opens in Numbers / Excel with readable Chinese; a 其他 row shows its text

**Dependencies:** Task 3

**Files:** `utils/listingSources.ts`, `tests/unit/listingSources.test.ts`, `utils/storeCsv.ts`, `app/admin/store/sources/page.tsx`

**Scope:** M

---

### Checkpoint: PR 1

- [ ] Unit tests, lint, build pass
- [ ] Spec criteria 1–8 checked on the dev server, with a screenshot of the page (summary, reconcile, detail)
- [ ] User review → commit, push, PR with before/after screenshots: the new page (after only), the sidebar, and the Store List toolbar + sorted 付款 column
- [ ] No rules or index deploy needed
- [ ] Reminder for the user after deploy: compare 12/1 → today with ECPay's 成功交易 total (spec criterion 9)

---

## PR 2 — `payment-refunds`

Starts from `main` once PR 1 is merged.

### Task 5: Refund rules — `paidOrders` and `validateRefund`, with tests

**Description:** The pure rules for which orders can be refunded and what a valid refund is.

**Acceptance criteria:**

- [ ] `paidOrders(payment)` returns the paid order and each `duplicatePaid` order, with `{ merchantTradeNo, amount, duplicate, refund? }`. It returns nothing for unpaid or simulated payments.
- [ ] `validateRefund()` returns the spec's codes in order: `not_paid`, `unknown_order`, `invalid_amount`, `invalid_date` (bad, before the payment, or after today in Taiwan time), `note_too_long`; null when valid

**Verification:**

- [ ] `tests/unit/paymentRefund.test.ts` covers every code, full and partial amounts, both order kinds, and a today/tomorrow edge in Taiwan time
- [ ] `npm run test:unit` passes

**Dependencies:** Checkpoint PR 1 (needs the `PaymentRefund` type)

**Files:** `utils/paymentRefund.ts` (new), `tests/unit/paymentRefund.test.ts` (new)

**Scope:** S

---

### Task 6: Admin records a refund from the Store List drawer

**Description:** First full refund path: list a listing's paid orders in the drawer and record a refund on one.

**Acceptance criteria:**

- [ ] `GET /api/admin/payments/refunds?storeId=` returns `paidOrders` for the store's payments. `POST` validates with `validateRefund`, then writes `refunds.<merchantTradeNo>` in a transaction (`recordRefund()`), with `recordedBy` = admin uid and `recordedAt` = server time. Errors are 400 with a code, or 404 for an unknown payment, and each write logs one `admin_payment_refund` JSON line (no note).
- [ ] The drawer's 刊登費 section shows a 「付款紀錄」 row (only when there are paid orders): trade number, amount, 重複付款 tag, the refund if any, and 「記錄退款」. The modal has amount (default full, max amount), date (default today, no future) and note (≤ 200).
- [ ] Saving updates the row without closing the drawer; the listing's status, `listingFee` and `acceleration` are untouched

**Verification:**

- [ ] Dev server: record a partial refund on a bundle; reload; it's still there; 刊登來源 shows 實收 lowered and the bundle still counted
- [ ] Record a full refund on a 單刊登 → 刊登來源 drops it from 付費刊登數 and tags its detail row 已退款
- [ ] The listing's 付款 tag and status are unchanged; a bad amount shows the API's error message
- [ ] Build and lint pass

**Dependencies:** Task 5

**Files:** `firebase/serverUtils/payment.ts`, `app/api/admin/payments/refunds/route.ts` (new), `app/admin/store/_components/ListingFeeInfo.tsx`, `app/admin/store/list/page.tsx`

**Scope:** M

---

### Task 7: Admin edits or deletes a refund; reject confirm copy

**Description:** Fix mistakes, and point admins to the new record step when they reject a paid bundle.

**Acceptance criteria:**

- [ ] 「修改」 opens the modal filled in; saving replaces the record (same POST)
- [ ] 「刪除」 confirms with the spec's text, then `DELETE` removes `refunds.<merchantTradeNo>` (`deleteRefund()`, transaction). It's a 404 if there's nothing to delete, and it's logged.
- [ ] The 「退件前請確認退款」 confirm adds 「退款後請在刊登費區塊記錄退款。」

**Verification:**

- [ ] Dev server: edit then delete the Task 6 refunds; 刊登來源 returns to the Task 6 starting numbers; a refunded duplicate (if mock data has one) moves between 待退款 and 已退款
- [ ] Build and lint pass

**Dependencies:** Task 6

**Files:** `firebase/serverUtils/payment.ts`, `app/api/admin/payments/refunds/route.ts`, `app/admin/store/_components/ListingFeeInfo.tsx`, `app/admin/store/list/page.tsx`

**Scope:** S

---

### Checkpoint: PR 2

- [ ] Unit tests, lint, build pass
- [ ] `payment-refunds` criteria 1–5 checked on the dev server, with drawer and report screenshots
- [ ] Test refunds on mock data removed, or left only if the user says so
- [ ] User review → commit, push, PR with before/after screenshots of the drawer
- [ ] No rules or index deploy needed
