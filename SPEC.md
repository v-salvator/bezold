# Spec: 後台「刊登來源」頁 ＋ 退款紀錄 (issue #144)

Status: approved (2026-12-20). Two modules, **one PR each**. Tracks [v-salvator/bezold#144](https://github.com/v-salvator/bezold/issues/144). Target from the issue: the report live before 2026-12-22.

The previous spec (付費刊登來源追蹤, #136) has shipped (#138–#140); it lives in git history.

## Objective

Since #138, every new listing stores the seller's answer to 「您從哪裡知道 Bezold？」 (`acquisitionSource` / `acquisitionSourceOther`). Marketing can only read it in the full store CSV, and has to join it with payments by hand. They need one admin page that shows, per channel, how many listings were submitted, how many paid, and how much money came in, so they can set ad budgets.

Refunds are done by hand (in the ECPay backend for cards, by bank transfer for ATM / 超商), and Firestore never hears about them, so 實收 would count refunded money. Admins need to record each refund so the report can subtract it.

### Capability map

| Module id         | Responsibility                                                                                               | Depends on |
| ----------------- | ------------------------------------------------------------------------------------------------------------ | ---------- |
| `listing-sources` | The 刊登來源 report page, its API and CSV. Reads `PaymentDoc.refunds` (absent = no refund).                  | —          |
| `payment-refunds` | Record, correct and delete a refund per ECPay order from the Store List drawer; writes `PaymentDoc.refunds`. | —          |

Both share one data shape, `PaymentDoc.refunds`, defined below and added to `types/Payment.ts` in the first PR. Neither calls the other.

Build order: `listing-sources` → `payment-refunds`. The report ships first to meet 12/22. Until `payment-refunds` ships no refund is recorded, so the report shows gross figures; refunds made before then are entered once it lands.

### User stories

- **Marketing:** I open 刊登來源 and see, for each source, submitted listings, paid listings, 付費率, how many bought each plan, 退款, 實收, 平均客單價 and its share of 實收, with a total row.
- **Marketing:** I see every paid listing with its source (the seller's own text for 其他), plan, amount, refund, payment method and ECPay trade number, and can download it as CSV.
- **Owner:** for 12/1 to today, I can check the page against the ECPay backend's successful transactions.
- **Marketing:** after phoning sellers and filling in a missing source in the admin edit page (it already has the 來源 field), the listing moves from 未填 to that source on reload.
- **Admin:** after refunding a seller (a rejected 加速包, a double payment), I open the listing in Store List, record the amount, date and a note, and the report and the 待退款 line update.

### Decisions (confirmed 2026-12-20)

| Question             | Decision                                                                                                                                                                       |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Test orders          | No prod test orders exist. Only payments with `simulatePaid: true` (dev only; prod notify rejects them) are left out. No team-email list, no new field.                        |
| ECPay reconciliation | 實收 leaves out duplicate payments and refunds. Under the totals, a reconcile line adds them back, so the total can be checked against ECPay.                                  |
| Date range           | Filters by **listing created date** (a cohort). Paid counts are the cohort's listings that paid, whenever they paid. Default: `LISTING_FEE_START` (12/1) → today, Taiwan days. |
| 送出刊登數           | Listings created on or after `LISTING_FEE_START`, any status except `draft`, not waived. Rejected and unpaid listings stay in.                                                 |
| Refunds              | **Record them** (`payment-refunds`). Record-only: the money still moves by hand, nothing calls ECPay.                                                                          |
| Backfilled sources   | **Not marked.** A source filled in by marketing is stored like a seller's answer.                                                                                              |

## Shared data: `PaymentDoc.refunds`

```ts
// * a refund done by hand (ECPay 退刷, or a bank transfer for ATM / 超商),
// * recorded by an admin. One per ECPay order; recording again replaces it.
export interface PaymentRefund<TimeType = Timestamp> {
  amount: number; // * NT$, 1 … payment.amount
  refundedOn: string; // * YYYY-MM-DD, Taiwan day the money went back
  note: string; // * "" when none, ≤ 200 characters
  recordedBy: string; // * admin uid
  recordedAt: TimeType;
}

export interface PaymentDoc {
  // …existing fields
  // * keyed by MerchantTradeNo: the paid order or one in duplicatePaid
  refunds?: Record<string, PaymentRefund>;
}
```

- A refund belongs to one ECPay order (a MerchantTradeNo), because duplicates are separate orders of the same payment doc.
- Only orders that took money can carry one: `paidMerchantTradeNo` and each entry of `duplicatePaid`.
- `payments` stays Admin SDK only: `firestore.rules` already denies clients, so no rules change.

---

## Module `listing-sources`

### Definitions

All of these live in one pure module, `utils/listingSources.ts`, so the unit tests pin them.

- **Cohort listing.** A store with `createTime` inside the range, `createTime >= LISTING_FEE_START`, `status !== "draft"`, and `listingFee?.status !== "waived"`. Missing `status` counts as pending (as everywhere else).
- **Source bucket.** `acquisitionSource` when it is one of `ACQUISITION_SOURCES`; otherwise **未填** (listings from 12/1–12/13, before the question shipped, and admin-created ones). One row per source in `ACQUISITION_SOURCES` order, then 未填, then 合計. Rows with 0 submitted are still shown, so the table never changes shape.
- **Settled order.** For a cohort listing with `listingFee.status === "paid"`: the payment `payments/{listingFee.paymentId}` when it exists, has `status === "paid"` and `simulatePaid !== true`; its order is `paidMerchantTradeNo`.
- **退款 of a listing.** `refunds[paidMerchantTradeNo].amount`, else 0.
- **Paid listing.** A cohort listing with a settled order whose 退款 is less than its `amount`. A fully refunded listing still counts as submitted, but not as paid.
- **實收 of a paid listing.** `payment.amount` (not `planAmount()`) minus its 退款.
- **Plan.** `payment.plan`; absent means `listing`. 單刊登 = `listing` (NT$500), 刊登＋熱門加速包 = `bundle` (NT$3,500). The columns count paid listings; a partly refunded bundle still counts as a bundle.
- **付費率** = paid ÷ submitted. **平均客單價** = 實收 ÷ paid. **占比** = this row's 實收 ÷ total 實收. Each shows 「—」 when its divisor is 0.
- **Duplicate order.** Each MerchantTradeNo in a paid payment's `duplicatePaid` is one extra charge of `payment.amount`. It never counts as 實收. This covers a second order on a paid payment, and a payment that paid after the listing was already paid or waived (its own trade number is in `duplicatePaid`, and it is not `listingFee.paymentId`). Counted for listings created in the range, waived ones included. **待退款** = its amount minus any refund recorded on it; the refunded part goes to 已退款.
- **Payment without a listing.** A paid, non-simulated payment whose store doc no longer exists (stores can be deleted through `DELETE /api/stores/[storeId]`). Its orders, less any refunds, go in the reconcile line, dated by the payment's `createTime`.

### Page

`/admin/store/sources`, sidebar item 「刊登來源」 under Store Management, after Sold Feedback. Menu key `store-sources` (what `useAdminMenuKey` derives from the path). Admin-gated like the rest of `/admin`.

**Top:** a `DatePicker.RangePicker` (default 12/1 → today, no dates before `LISTING_FEE_START` selectable) and a 「匯出 CSV」 button.

**Summary table** (Ant `Table`, no paging), one row per source bucket, plus a bold 合計 row:

| 來源 | 送出刊登數 | 付費刊登數 | 付費率 | 單刊登 NT$500 | 刊登＋加速包 NT$3,500 | 退款 | 實收金額 | 平均客單價 | 占比 |
| ---- | ---------- | ---------- | ------ | ------------- | --------------------- | ---- | -------- | ---------- | ---- |

退款 is what was refunded on the bucket's settled orders (duplicates are not in it).

**Reconcile line**, under the summary:

> 實收 NT$A ＋ 已退款 NT$R ＋ 重複付款待退款 NT$X（N 筆）＋ 已刪除刊登的付款 NT$Y（M 筆）＝ NT$B，應等於綠界後台同期間的成功交易金額。若綠界的金額已扣除退刷，請比對 NT$(B − R)。

已退款 R covers refunds on settled and duplicate orders. Parts that are 0 are left out of the sentence. The "same period" check only holds when the range starts at 12/1: ECPay lists by payment date, the page by listing date. The line says so when the range starts later.

**Detail table**, one row per cohort listing with a settled order (fully refunded ones included, tagged 已退款), newest payment first, paged at 50:

| 付款時間 | 店名 | 來源 | 方案 | 金額 | 退款 | 實收 | 付款方式 | 綠界交易編號 |
| -------- | ---- | ---- | ---- | ---- | ---- | ---- | -------- | ------------ |

- 付款時間: `payment.paymentDate` (ECPay's own Taiwan-time string, so it matches the ECPay backend), falling back to `listingFee.paidAt`.
- 店名 links to `/admin/store/edit/{storeId}`.
- 來源: the label; 其他 shows 「其他：{acquisitionSourceOther}」; missing shows 未填.
- 退款: 「NT$r · YYYY-MM-DD」, or 「—」.
- 付款方式: `paymentTypeLabel(payment.paymentType)`.
- 綠界交易編號: `payment.tradeNo`.
- The 來源 column has Ant `filters`, one per bucket.

**CSV**: built in the browser from the detail rows in the current date range (all sources, whatever the column filter shows). UTF-8 BOM, CRLF, Chinese headers matching the table (退款 split into amount and date), plus `storeId` and `MerchantTradeNo`. Seller-typed text (店名, 其他) goes through the same formula guard as the store CSV. File name `bezold-listing-sources-YYYYMMDD.csv` (Taiwan date).

**States**: loading spinner; an error `Alert` if the API fails; an `Alert` listing any listing whose `listingFee` says paid but whose payment doc is missing or not paid, so it can be fixed (left out of the counts). Simulated payments are left out without an alert: they are expected in dev.

### Data flow

- `GET /api/admin/listing-sources` (`verifyAdminToken`, `dynamic = "force-dynamic"`) reads with the Admin SDK:
  - stores with `createTime >= LISTING_FEE_START` (`findStoresCreatedSince`, a single-field range; no new index);
  - payments with `status == "paid"` (single-field equality; no new index).
- It returns only what the page needs. Per listing: `id`, `storeName`, `createTime`, `status`, `acquisitionSource`, `acquisitionSourceOther`, `listingFee` (status, paymentId, paidAt, plan). Per payment: `id`, `storeId`, `plan`, `amount`, `paymentType`, `paymentDate`, `tradeNo`, `paidMerchantTradeNo`, `duplicatePaid`, `simulatePaid`, `createTime`, and `refunds` as `{ amount, refundedOn }` per order. **Never** `userInfo`, email, phone, LINE, the seller uid, or a refund's note or `recordedBy`.
- The page filters by date and computes everything with `utils/listingSources.ts`, so changing the range needs no refetch.
- Read-only: no Firestore writes, no `firestore.rules` change, no index change.

### Files

| File                                           | Change                                                                                                                                                                             |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `types/Payment.ts`                             | `PaymentRefund`, `PaymentDoc.refunds` (the shared shape).                                                                                                                          |
| `types/ListingSources.ts` (new)                | Response types shared by the route and the page.                                                                                                                                   |
| `utils/listingSources.ts` (new)                | Pure: cohort filter, `summarizeListingSources()`, `paidListingRows()`, `reconcile()`, `toListingSourcesCsv()`, `listingSourcesFileName()`. Relative imports only.                  |
| `tests/unit/listingSources.test.ts` (new)      | The definitions above, case by case.                                                                                                                                               |
| `utils/storeCsv.ts`                            | Export the existing cell formatting, escaping and formula guard (one small exported helper) so the new CSV reuses them, not a copy. Store CSV output unchanged (its tests pin it). |
| `firebase/serverUtils/payment.ts`              | `findPaidPayments()`: payments with `status == "paid"`.                                                                                                                            |
| `app/api/admin/listing-sources/route.ts` (new) | Admin-gated GET; maps to the response shape above.                                                                                                                                 |
| `app/admin/store/sources/page.tsx` (new)       | The page. Ant components only, no CSS module needed.                                                                                                                               |
| `components/AdminSidebar.tsx`                  | 「刊登來源」 item + route.                                                                                                                                                         |

### Success criteria

1. 「刊登來源」 appears under Store Management and opens `/admin/store/sources`, highlighted in the sidebar; non-admins cannot load it or its API.
2. The summary has one row per source in `ACQUISITION_SOURCES` order, then 未填 and 合計, with all ten columns computed as in Definitions.
3. Drafts, waived listings, listings created before 12/1, and simulated payments never count; duplicates and refunds never count as 實收; a fully refunded listing is submitted but not paid.
4. The detail table lists exactly the cohort listings with a settled order, with the nine columns above, 其他 text visible, and links to admin edit.
5. 「匯出 CSV」 downloads the detail rows of the range and opens cleanly in Excel with Chinese text.
6. The reconcile line adds 實收, 已退款, 待退款 and deleted-listing payments, and shows both totals (with and without 已退款).
7. Changing the date range updates both tables and the reconcile line without a refetch.
8. A source filled in later through admin edit moves that listing out of 未填 on reload.
9. After deploy (the user checks): for 12/1 → today, one of the two reconcile totals equals the ECPay backend's successful transactions.

---

## Module `payment-refunds`

### Behaviour

- **Where.** In the Store List drawer's 刊登費 section (`ListingFeeSection`), a new row 「付款紀錄」 lists the listing's paid orders. Each one shows its MerchantTradeNo, amount, a 重複付款 tag for duplicates, and either 「已退款 NT$r · YYYY-MM-DD · note」 or nothing. The row appears only when the listing has at least one paid order.
- **Record.** 「記錄退款」 on an order with no refund opens a modal:
  - 退款金額: `InputNumber`, default the order's full amount, 1 … amount;
  - 退款日期: `DatePicker`, default today, no future days;
  - 備註: `TextArea`, optional, ≤ 200 characters (e.g. 「退件，退加速包 3,000」).
  - On save: a success message, and the row updates without closing the drawer.
- **Correct.** 「修改」 opens the same modal filled in; saving replaces the record.
- **Delete.** 「刪除」 asks for confirmation (「刪除這筆退款紀錄？綠界或銀行的退款不會因此改變。」) and removes the record.
- **Nothing else changes.** No change to the listing's status, `listingFee`, `acceleration`, emails, or GA4. Recording a refund does not move money, and moving money does not record a refund.
- **Reject copy.** The existing 「退件前請確認退款」 confirm adds: 「退款後請在刊登費區塊記錄退款。」

### API

`/api/admin/payments/refunds`, all three gated with `verifyAdminToken`, `dynamic = "force-dynamic"`:

- `GET ?storeId=…` → the store's paid orders: `{ paymentId, merchantTradeNo, amount, duplicate: boolean, paymentDate, refund?: { amount, refundedOn, note } }[]`, read with `findPaymentsForStore`, simulated payments left out.
- `POST { paymentId, merchantTradeNo, amount, refundedOn, note }` → records or replaces that order's refund, in a transaction, with `recordedBy` = the admin uid and `recordedAt` = server time. 400 with a code when `validateRefund` fails; 404 for an unknown payment.
- `DELETE { paymentId, merchantTradeNo }` → removes that order's refund (`FieldValue.delete()` on `refunds.<merchantTradeNo>`); 404 if there was none.
- Every write logs one JSON line, like the store export audit: `{ event: "admin_payment_refund", action, adminUid, paymentId, merchantTradeNo, amount }`. Never the note.

`validateRefund()` (pure, in `utils/paymentRefund.ts`) returns the first error or null:

| Code             | When                                                             |
| ---------------- | ---------------------------------------------------------------- |
| `not_paid`       | the payment's status is not `paid`, or it is simulated           |
| `unknown_order`  | `merchantTradeNo` is neither `paidMerchantTradeNo` nor duplicate |
| `invalid_amount` | not an integer, < 1, or > `payment.amount`                       |
| `invalid_date`   | not a real `YYYY-MM-DD`, before the payment, or after today      |
| `note_too_long`  | note longer than 200 characters                                  |

Our MerchantTradeNos are `BZ` + digits + `TRADE_NO_ALPHABET` characters (`newMerchantTradeNo` in `lib/ecpay/aio.ts`), with no dots or slashes, so they are safe as a field-path key. `validateRefund` only accepts one already on the payment anyway.

### Files

| File                                             | Change                                                                       |
| ------------------------------------------------ | ---------------------------------------------------------------------------- |
| `utils/paymentRefund.ts` (new)                   | Pure: `paidOrders(payment)`, `validateRefund()`. Relative imports only.      |
| `tests/unit/paymentRefund.test.ts` (new)         | Every error code, both order kinds, full and partial amounts.                |
| `firebase/serverUtils/payment.ts`                | `recordRefund()`, `deleteRefund()` (transactions).                           |
| `app/api/admin/payments/refunds/route.ts` (new)  | GET / POST / DELETE above.                                                   |
| `app/admin/store/_components/ListingFeeInfo.tsx` | 付款紀錄 row, refund modal (as a sub-component at the bottom of the file).   |
| `app/admin/store/list/page.tsx`                  | Fetch the drawer listing's orders; wire record / edit / delete; reject copy. |

### Success criteria

1. A paid listing's drawer lists its paid orders, duplicates tagged; a listing with no paid order shows no 付款紀錄 row.
2. Recording, correcting and deleting a refund works from the drawer and survives a reload; each write leaves one audit log line.
3. The API refuses every case in the `validateRefund` table with its code, and refuses non-admins.
4. After a refund is recorded, 刊登來源 shows it: a full refund of a settled order drops the listing from 付費刊登數; a partial one lowers 實收; a refunded duplicate moves from 待退款 to 已退款.
5. The listing's status, `listingFee` and `acceleration` are unchanged by any refund action.

---

## Tech Stack

Existing only: Next.js 14 App Router, TypeScript, Ant Design 5 (`Table`, `DatePicker`, `Alert`, `Button`, `Modal`, `InputNumber`), dayjs, Firebase Admin SDK. No new dependencies.

## Commands

```bash
nvm use                                       # Node 24
npm run test:unit                             # includes listingSources and paymentRefund tests
npx eslint --no-eslintrc -c .eslintrc.json app components utils firebase lib   # lint inside a worktree
npx prettier --write <changed files>
npm run build
npm run dev                                   # check against mock data (.env.development: ENV_VERSION=dev)
```

## Code Style

Follow the existing pure-util style (`utils/soldFeedback.ts`, `utils/payment.ts`): relative runtime imports, readable names, `// *` comments for the why.

```ts
// * no runtime `@/` imports here — tests/unit runs this file with plain
// * `node --test`, which cannot resolve the alias. Type-only imports are fine.
import { ACQUISITION_SOURCES } from "../constant/acquisitionSource.ts";
import { LISTING_PLAN } from "../constant/payment.ts";

// * 實收 is the settled order's own amount, less what was refunded by hand
export const netAmount = (payment: ListingSourcePayment) =>
  payment.amount -
  (payment.refunds?.[payment.paidMerchantTradeNo ?? ""]?.amount ?? 0);
```

Never single-letter names; `cn()` if any conditional classes appear; prettier on every changed file.

## Testing Strategy

- **Unit (`node --test`), the main proof.**
  - `tests/unit/listingSources.test.ts`:
    - cohort: drafts, waived, pre-12/1 and out-of-range listings are left out; missing status counts; range edges use Taiwan days (a listing at 12/1 00:00 Taipei is in, 11/30 23:59 is out);
    - buckets: each known source, unknown or missing → 未填; zero rows still present; 合計 = sum of rows;
    - paid: needs `listingFee.paymentId` to match a paid, non-simulated payment; a second paid payment on the same listing is a duplicate, not 實收;
    - amounts from `payment.amount`; plan absent = 單刊登; bundle counted in its column;
    - refunds: full refund → submitted but not paid; partial → paid, 實收 net, still in its plan column; refund on a duplicate → 已退款, not 待退款;
    - 付費率 / 平均客單價 / 占比, and 「—」 for a 0 divisor;
    - reconcile: `duplicatePaid` × amount; a payment for a waived listing; a payment whose store is gone; both totals;
    - CSV: BOM, CRLF, Chinese headers, 其他 text, refund columns, formula-guarded 店名, file name date in Taiwan time.
  - `tests/unit/paymentRefund.test.ts`: `paidOrders` (paid order + duplicates, none for unpaid or simulated) and every `validateRefund` code.
- **Store CSV**: `tests/unit/storeCsv.test.ts` keeps passing unchanged after the helper is exported.
- **No rules test**: the browser SDK reads and writes nothing new; `payments` stays Admin SDK only.
- **Manual (dev, mock collections)**: pay test listings with ECPay's stage test card, not the stage backend's 模擬付款 (those are `simulatePaid` and never count). Then:
  - 刊登來源: check one row of each kind by hand (a paid listing, a bundle, a 其他, a 未填, a waived one left out); download the CSV and open it in Excel / Numbers; a non-admin token gets 401/403.
  - Refunds (second PR): record a partial refund on a bundle, a full refund on a 單刊登, edit one, delete one; after each, reload 刊登來源 and check the numbers; check the listing's status and 刊登費 tag did not change.
- **Owner check after deploy (prod, the user)**: 12/1 → today, one of the reconcile totals equals the ECPay backend's successful-transaction total for the same days.

## Boundaries

- **Always:** use `COLLECTIONS.*`; gate every route with `verifyAdminToken`; strip seller contact from responses; reuse `LISTING_FEE_START`, `ACQUISITION_SOURCES`, `paymentTypeLabel` and the store CSV helpers rather than copying them; run unit tests, lint and prettier before handing over.
- **Ask first:** any Firestore write or field beyond `PaymentDoc.refunds`; a new composite index; changing how payments are applied, how the store CSV looks, or the listing's state on refund; a GA4 `refund` event; reading prod data.
- **Never:** call an ECPay refund or DoAction API; put seller email, phone, LINE or uid in a response or CSV; edit rules or indexes in the Firebase console; change `firestore.rules`; commit before the user has reviewed.

## Both PRs pass

`npm run test:unit`, lint and `npm run build`.

## Known limits (documented, not fixed)

- **Refunds are only as good as the records.** A refund nobody records still counts as 實收.
- **Refunds on deleted listings can't be recorded.** The drawer needs the listing; their payments stay in the reconcile line at full amount.
- **Backfilled sources look like seller answers** (decided: not marked).
- **Admin-created listings count as submitted.** A listing made in Store Create or Batch Stores has no source and no `listingFee`, so until an admin waives it (needed before approval) it counts under 未填 as submitted and unpaid.
- **Cohort vs. payment date.** For a range that starts after 12/1, a listing created before the range but paid inside it is not counted, so ECPay's figure for those days can differ.

## Open Questions

None.
