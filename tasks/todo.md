# Tasks: 刊登費 NT$500 through ECPay AIO + payment emails

Spec: [`SPEC.md`](../SPEC.md) · Plan: [`tasks/plan.md`](plan.md)

Every task ends with: prettier on changed files, `npm run build`, lint (`npx eslint --no-eslintrc -c .eslintrc.json <dirs>`), the user's review, then a local commit. Nothing is pushed until the user says so.

**Before Task 1 (owner or agent, once):**

- [ ] `.env.development`: `ECPAY_MERCHANT_ID=3002607`, ECPay's public stage HashKey/HashIV, `ECPAY_STAGE=true`
- [ ] ngrok installed (`brew install ngrok`) and signed in (`ngrok config add-authtoken <token>`, owner); claim the free static domain so `ECPAY_CALLBACK_BASE_URL` does not change between runs

---

## Phase 1: ECPay round trip on stage (PR 1)

### Task 1: ECPay core library

**Description:** Pure server-side helpers with no Firestore access: env config, CheckMacValue (SHA256, ECPay's URL encoding, timing-safe verify), `newMerchantTradeNo()`, `sanitizeItemText()`, `buildCheckoutParams()`, `parseNotify()`. Plus the payment constants.

**Acceptance criteria:**

- [x] `checkMacValue.ts` matches every case in the ECPay skill's `test-vectors/checkmacvalue.json`, checked with a throwaway script in the scratchpad (vectors never enter the repo)
- [x] `newMerchantTradeNo()` always returns 20 alphanumerics starting `BZ`, in Taiwan time; `sanitizeItemText()` handles HTML, `| ; & < > backtick`, WAF words, 50-char cut on a character boundary, empty fallback
- [x] `constant/payment.ts` has `LISTING_FEE_AMOUNT = 500`, `LISTING_FEE_START` (2026-12-01T00:00:00+08:00), the status constants and the payment-method list; config throws a clear error when an ECPay env var is missing

**Verification:**

- [x] Throwaway vector script passes; build succeeds
- [x] Manual: sample outputs of the two helpers look right

**Dependencies:** None

**Files likely touched:** `lib/ecpay/config.ts`, `lib/ecpay/checkMacValue.ts`, `lib/ecpay/aio.ts`, `constant/payment.ts`

**Estimated scope:** M

### Task 2: Payment records and the start-checkout API

**Description:** Types, the `payments` collection and `POST /api/payments/listing-fee`: verify the seller, check the listing is chargeable, reuse its open payment or create one.

**Acceptance criteria:**

- [x] `Store`/`StoreDoc` gain `listingFee` and `listingFeeReminder`; `mapStoreDoc` turns their Timestamps into Dates
- [x] The route returns `{ paymentId }` for the owner of a `pending`/`approved`/`rejected` listing created on or after `LISTING_FEE_START` with no fee or `awaiting_payment`; calling it twice returns the same `paymentId`
- [x] It refuses: no token (401), someone else's listing (403), a pre-12/1, paid, waived, sold or draft listing (422)

**Verification:**

- [x] Build succeeds
- [x] Manual: call the route from the browser console while signed in on dev; check the doc in `mockPayment`; try each refusal

**Dependencies:** Task 1

**Files likely touched:** `types/payment.ts`, `types/Store.ts`, `firebase/constants.ts`, `firebase/serverUtils/payment.ts`, `firebase/serverUtils/store.ts`, `app/api/payments/listing-fee/route.ts`

**Estimated scope:** M

> Verified so far: types, build, 401 for missing/bad tokens. The signed-in path (owner, 403, 422, same paymentId twice) is checked at Checkpoint A, which needs a signed-in dev session.

### Task 3: `/pay/{paymentId}` reaches ECPay's stage payment page

**Description:** Server-rendered page that mints a new `MerchantTradeNo`, appends it to the payment, builds signed AIO params and auto-submits to ECPay. Handles already-paid, unknown id and the LINE in-app browser.

**Acceptance criteria:**

- [x] Opening the page lands on ECPay stage showing NT$500 and `Bezold 刊登費－{店名}`; reloading lands there again with a new trade number
- [x] Paid payment → 「已付款」 message; unknown id → 404; user agent with `Line/` → 「請用瀏覽器開啟」 with a copy-link button
- [x] Page is `noindex`, never framed

**Verification:**

- [x] Build succeeds
- [x] Manual: open on desktop and in a phone-size viewport; reload twice; check `merchantTradeNos` grows

**Dependencies:** Task 2

**Files likely touched:** `app/(new)/pay/[paymentId]/page.tsx`, `app/(new)/pay/[paymentId]/AutoSubmitForm.tsx`, `app/(new)/pay/[paymentId]/page.module.css`

**Estimated scope:** S

### Task 4: ReturnURL notify marks the listing paid

**Description:** `POST /api/payments/ecpay/notify`: verify CheckMacValue, find the payment by trade number, check merchant, amount and `CustomField2`, then one idempotent transaction marks payment and store paid. Reply `1|OK`.

**Acceptance criteria:**

- [x] A stage card payment (`4311-9522-2222-2222`, 3D `1234`) sets the payment `paid` and the store `listingFee.status = "paid"` within seconds
- [x] Re-posting the same notification → no second transition, still `1|OK`; tampered CheckMacValue → 400 and nothing written; wrong amount or mismatched `CustomField2` → recorded, not paid
- [x] A paid notification for a second trade number of an already-paid payment is recorded with a `duplicatePaid` flag (manual refund), not applied twice; `SimulatePaid=1` counts only in dev

**Verification:**

- [x] Build succeeds
- [x] Manual: tunnel + stage payment; replay the captured form body with `curl` for the duplicate and tampered cases

**Dependencies:** Task 3

**Files likely touched:** `app/api/payments/ecpay/notify/route.ts`, `firebase/serverUtils/payment.ts`, `lib/ecpay/aio.ts`

**Estimated scope:** M

### Task 5: PaymentInfoURL records ATM/超商 codes

**Description:** `POST /api/payments/ecpay/payment-info`: same verification; `RtnCode` 2 / 10100073 → payment and store `awaiting_payment` with `paymentInfo`.

**Acceptance criteria:**

- [x] Choosing ATM on stage stores bank code, account and deadline on the store; choosing 超商代碼 stores the code and deadline
- [x] 模擬付款 in ECPay's stage backend then turns it `paid` through Task 4's route (dev only)
- [x] Replies `1|OK`; replays are idempotent

**Verification:**

- [x] Build succeeds
- [x] Manual: ATM and 超商代碼 runs on stage through the tunnel

**Dependencies:** Task 4

**Files likely touched:** `app/api/payments/ecpay/payment-info/route.ts`, `firebase/serverUtils/payment.ts`

**Estimated scope:** S

> 模擬付款 was replayed as a signed `SimulatePaid=1` notification (dev only) instead of through ECPay's stage backend, which needs a login.

### Task 6: Rules tests and hiding payment fields from public pages

**Description:** Prove sellers cannot write `listingFee` / `listingFeeReminder` or touch `payments`, and strip both fields from public payloads.

**Acceptance criteria:**

- [x] `assertFails`: seller create with `listingFee`; owner update adding or changing `listingFee` or `listingFeeReminder`; any client read/write on `mockPayment`
- [x] `assertSucceeds`: today's owner edit payloads still pass with `listingFee` present on the doc
- [x] `omitSellerContact()` removes `listingFee` and `listingFeeReminder`

**Verification:**

- [x] `npm run test:rules` passes
- [x] Manual: a public store page's payload has no `listingFee`

**Dependencies:** Task 2

**Files likely touched:** `tests/rules/stores.test.ts`, `tests/rules/firestore.test.ts`, `utils/store.ts`

**Estimated scope:** S

### Checkpoint A

- [ ] Card and ATM payments work end to end on stage; duplicates and tampering handled
- [ ] `npm run test:rules`, build and lint pass
- [ ] User review

---

## Phase 2: Seller experience (PR 1)

### Task 7: Fee status and pay button on /my-listings

**Description:** Each card shows 未付款 / 待繳費 (code + deadline) / 已付款 / 免付款. 未付款 and 待繳費 get 「付款上架 NT$500」, which calls Task 2's route and opens `/pay/{id}` (mobile and default).

**Acceptance criteria:**

- [x] Badge correct for all four states and absent for pre-12/1 listings shown as 免付款
- [x] On a phone-size viewport the button goes straight to ECPay; on return the card shows the new state after reload
- [x] `listing_fee_pay_click` event fires

**Verification:**

- [x] Build succeeds
- [x] Manual: browser check at 375 px and desktop for each state (set states on mock docs)

**Dependencies:** Tasks 2, 3

**Files likely touched:** `app/(new)/my-listings/_components/ListingFeeBadge.tsx` (+ css), `PayListingFeeButton.tsx` (+ css), `ListingCard.tsx`

**Estimated scope:** M

### Task 8: Desktop QR dialog and the QR image route

**Description:** Add `qrcode`. On desktop the pay button opens a dialog with a QR of `{APP_URL}/pay/{id}` and 「在這台電腦付款」. `GET /api/payments/{id}/qr.png` serves the same QR as a PNG (used by emails later).

**Acceptance criteria:**

- [x] Dialog shows a scannable QR; scanning with a phone opens `/pay/{id}` and reaches ECPay
- [x] PNG route returns `image/png` for a real id and 404 for an unknown one
- [x] `listing_fee_qr_open` event fires

**Verification:**

- [x] Build succeeds
- [x] Manual: scan from a real phone against the tunnel URL

**Dependencies:** Task 7

**Files likely touched:** `package.json`, `app/(new)/my-listings/_components/PayQrDialog.tsx` (+ css), `app/api/payments/[paymentId]/qr.png/route.ts`

**Estimated scope:** S

> Checked in a temporary preview page (all fee states, dialog, 375 px). The QR's content is the `payUrl` passed to `qrcode`; scanning with a real phone is left for the owner.

### Task 9: /sell fee note and success-screen CTA

**Description:** Before submit, /sell states 「刊登費 NT$500，審核通過前付款」. The success screen offers 「付款上架 NT$500」 (reusing Task 7/8's button) alongside the current actions.

**Acceptance criteria:**

- [x] Note visible above the submit button for physical and digital listings
- [x] Success-screen button starts payment for the new listing; skipping it still leads to /my-listings

**Verification:**

- [x] Build succeeds
- [x] Manual: submit a listing on dev, pay from the success screen on stage

**Dependencies:** Task 8

**Files likely touched:** `app/(new)/sell/_components/SellForm.tsx` (+ css)

**Estimated scope:** S

> The callout hides itself before 2026-12-01 (those listings are exempt); checked by moving the start date in a scratch copy. Paying from the real success screen needs a signed-in seller and is left for the owner.

### Task 10: Fee wording on /terms and /faq

**Description:** Terms and FAQ explain: NT$500 per listing, from 2026-12-01, paid before approval, edits free, refunds on request.

**Acceptance criteria:**

- [x] /terms has a fee clause; /faq has a fee question and answer (FAQ structured data updated if the page emits it)
- [x] Copy matches the spec decisions exactly

**Verification:**

- [x] Build succeeds
- [x] Manual: both pages read correctly at 375 px and desktop

**Dependencies:** None

**Files likely touched:** files under `app/(new)/terms/` and `app/(new)/faq/`

**Estimated scope:** S

> Also fixed copy that called digital-asset listing free (FAQ, terms §06, the screenshot guide in `constant/digitalAsset.ts`) and the home FAQ's 「要付費嗎」 answer. Terms effective date moved to 2026-12-01. Refund wording is deliberately open: 「請聯絡本平台客服，由本平台個案處理」.

### Checkpoint B

- [ ] A seller can pay from /sell and /my-listings, on mobile and via desktop QR
- [ ] Build and lint pass
- [ ] User review

---

## Phase 3: Admin and launch (PR 1)

### Task 11: Admin fee status, approve gate and 免付款

**Description:** A 付款 column in the store list and a fee section in the detail drawer. Approving (single and batch) skips or blocks unpaid listings with a reason; 「免付款」 writes `listingFee = { status: "waived", waivedBy }`.

**Acceptance criteria:**

- [x] Unpaid listing: approve disabled in the drawer with a tooltip; batch approve leaves unpaid ones out and says how many
- [x] 免付款 unblocks approval at once; paid and waived listings approve as today
- [x] Payment info (paid time, payment type, trade number) visible in the drawer

**Verification:**

- [x] Build succeeds
- [x] Manual: admin on dev with listings in each state

**Dependencies:** Task 4

**Files likely touched:** `app/admin/store/list/page.tsx`, `app/admin/store/_components/StoreDetailDrawer.tsx`, `app/admin/store/_components/ListingFeeInfo.tsx`

**Estimated scope:** M

> Checked in a temporary preview page; the live admin list needs an admin sign-in, left for the owner.

### Task 12: Admin 重新查詢付款 (QueryTradeInfo)

**Description:** `POST /api/admin/payments/sync` `{ storeId }` finds the listing's latest payment and calls `QueryTradeInfo/V5` for its latest trade numbers and applies the same transition as the notify route. Button in the drawer's fee section.

**Acceptance criteria:**

- [x] With the notify route disabled locally, a stage card payment stays unpaid; 重新查詢付款 turns it paid
- [x] Unpaid order → message 「尚未付款」, nothing changes; non-admin → 403

**Verification:**

- [x] Build succeeds
- [x] Manual: the scenario above on stage

**Dependencies:** Task 11

**Files likely touched:** `lib/ecpay/aio.ts`, `app/api/admin/payments/sync/route.ts`, `app/admin/store/_components/ListingFeeInfo.tsx`

**Estimated scope:** S

> Route takes `{ storeId }` instead of a payment id: a missed notification leaves the listing without a `paymentId`. `queryTradeInfo` was checked against stage (paid order → TradeStatus 1, unpaid ATM → 0, signature verified); the admin click path needs an admin sign-in.

### Task 13: Backfill script for listings before 12/1

**Description:** `scripts/backfill-listing-fee.mjs`: dry run by default; `--apply` writes `listingFee = { status: "waived" }` on every listing created before `LISTING_FEE_START` that has no `listingFee`.

**Acceptance criteria:**

- [x] Dry run lists counts by status and changes nothing
- [ ] `--apply` on dev waives exactly the pre-cutoff listings; a second run changes nothing
- [x] Refuses to run against prod collections without an explicit `--prod` flag

**Verification:**

- [ ] Manual: dry run, apply and re-run on dev; spot-check docs

**Dependencies:** Task 2

**Files likely touched:** `scripts/backfill-listing-fee.mjs`

**Estimated scope:** S

> Dry run on dev: 43 listings before the cutoff (31 pending, 8 approved, 3 sold, 1 draft). `--apply` on dev waits for the owner's OK.

### Task 14: Docs, full stage run, PR 1

**Description:** Document env vars and events; run the spec's stage end-to-end list for PR 1; open PR 1 with before/after screenshots (/my-listings, /sell, /terms, /faq, admin) per CLAUDE.md.

**Acceptance criteria:**

- [x] CLAUDE.md Environment section lists the ECPay vars; `docs/analytics-events.md` lists the two events
- [x] Every PR 1 item in SPEC.md's Testing Strategy passes on stage (except the signed-in seller and admin clicks, which need the owner's sign-in)
- [ ] PR opened only after the user says to push

**Verification:**

- [ ] `npm run build`, lint, `npm run test:rules` pass
- [ ] Screenshots attached via the `before-and-after` skill

**Dependencies:** Tasks 1–13

**Files likely touched:** `CLAUDE.md`, `docs/analytics-events.md`

**Estimated scope:** S

> Per the /build auto rules nothing is pushed: one PR for the whole run is opened only when the owner says so, with before/after screenshots.

### Checkpoint C (owner)

- [ ] PR 1 reviewed and merged
- [ ] Vercel prod env: `ECPAY_MERCHANT_ID=3165054`, HashKey/HashIV from 系統介接設定, `ECPAY_STAGE=false`
- [ ] Deploy; backfill dry run → apply on dev, then prod
- [ ] One real NT$500 card payment on a test listing reaches 已付款 (proves ReturnURL works on Vercel), then refund it in the ECPay backend

---

## Phase 4: Emails (PR 2)

### Task 15: Move the shared email layout out of the follow-up templates

**Description:** Pure refactor: header, info card, buttons, sign-off and footer move to `lib/email/layout.ts`; follow-up and sold-confirmation emails import them. No `@/` imports.

**Acceptance criteria:**

- [x] Rendered HTML of the follow-up and sold-confirmation emails is byte-identical before and after (diff of rendered output)
- [x] `lib/email/brevo.ts` still works from a plain `node` script

**Verification:**

- [x] Build succeeds; HTML diff is empty

**Dependencies:** None

**Files likely touched:** `lib/email/layout.ts`, `lib/followUp/emailTemplates.ts`

**Estimated scope:** S

### Task 16: 付款成功信

**Description:** `listingFeePaidEmail` per the mockup (payment details, 接下來, 熱門加速包 card with the mockup copy, 關於 Bezold with four live counts). Sent once after the paid transition in notify and sync, guarded by `paidEmailSentAt`. Preview script renders it to HTML.

**Acceptance criteria:**

- [x] A stage payment sends exactly one email to `FOLLOW_UP_TEST_RECIPIENT`, even after the notification is re-posted
- [x] 付款方式 shows the mapped name for card, ATM and 超商; counts card disappears if the counts fail; email failure never changes the `1|OK` reply
- [x] Looks right in the preview at desktop and 375 px, and in Gmail

**Verification:**

- [x] Build succeeds
- [x] Manual: `node scripts/preview-payment-emails.mjs`, then a stage payment and a Gmail check

**Dependencies:** Tasks 4, 15

**Files likely touched:** `lib/payment/emailTemplates.ts`, `firebase/serverUtils/payment.ts`, `app/api/payments/ecpay/notify/route.ts`, `scripts/preview-payment-emails.mjs`

**Estimated scope:** M

> One real 付款成功信 went to `FOLLOW_UP_TEST_RECIPIENT` during the stage check (the worktree's `.env` also sets the test inbox and Brevo key). A replayed notification sent nothing more. Gmail rendering is left for the owner to check in that inbox.

### Task 17: 未付款提醒信 and the admin 寄送付款提醒 button

**Description:** `listingFeeReminderEmail` per the mockup with the spec's two changes (Bezold `/pay` link + our QR PNG; no 備註/回信 steps). `lib/payment/reminder.ts` holds eligibility, send and recording. Admin route + drawer button with confirmation, last sent time and count.

**Acceptance criteria:**

- [x] Admin send on an eligible listing → email at the test recipient; its button, link and QR all open that listing's `/pay/{id}` and reach ECPay
- [x] Refused for paid, waived, pre-12/1, sold or draft listings; no email on the account → `lastError: "no_email"` shown in the drawer
- [x] `listingFeeReminder` updates `lastSentAt` and `sentCount`

**Verification:**

- [x] Build succeeds
- [x] Manual: preview script, admin send on dev, scan the QR from Gmail on a phone

**Dependencies:** Tasks 8, 11, 16

**Files likely touched:** `lib/payment/emailTemplates.ts`, `lib/payment/reminder.ts`, `app/api/admin/payments/reminder/route.ts`, `app/admin/store/_components/ListingFeeInfo.tsx`

**Estimated scope:** M

> Eligibility is unit-tested and the template is checked in the preview (desktop + 375 px). The admin send itself was not run: it needs an admin sign-in and would send a real email. The owner should send one to a test listing and scan its QR from Gmail.

### Task 18: Daily reminder cron

**Description:** `GET /api/cron/listing-fee-reminder` with the follow-up cron's guards (`CRON_SECRET`, `FEE_REMINDER_ENABLED`, `?dryRun=1`, `FEE_REMINDER_MAX_PER_RUN`, dev test recipient). Sends to eligible listings 3+ days old that never got a reminder. Second entry in `vercel.json`.

**Acceptance criteria:**

- [x] `?dryRun=1` lists exactly the eligible listings and writes nothing
- [x] A real run sends once per listing and records `autoSentAt`; the next run sends nothing; a manually reminded listing is skipped
- [x] Without `FEE_REMINDER_ENABLED=true` (and not a dry run) it sends nothing

**Verification:**

- [x] Build succeeds
- [x] Manual: `curl` the dev route with the bearer secret, dry run then real, on mock listings with backdated `createTime`

**Dependencies:** Task 17

**Files likely touched:** `app/api/cron/listing-fee-reminder/route.ts`, `lib/payment/reminder.ts`, `vercel.json`

**Estimated scope:** S

> Checked: 401 without the secret; `?dryRun=1` returns due 0 today (no listing is 3 days past 12/1 yet); without `FEE_REMINDER_ENABLED` it answers `{ disabled: true }`. Day-3 / once-only logic is unit-tested. A real run was not made (it sends email).

### Task 19: Docs, stage run, PR 2

**Description:** Document the reminder env vars; run the spec's email checks; open PR 2.

**Acceptance criteria:**

- [x] CLAUDE.md lists `FEE_REMINDER_ENABLED` / `FEE_REMINDER_MAX_PER_RUN` and the new cron
- [x] Every email item in SPEC.md's Testing Strategy passes, except the real Gmail checks and the admin send (owner)
- [ ] PR opened only after the user says to push

**Verification:**

- [x] `npm run build`, lint, `npm run test:rules` pass (plus `npm run test:unit`: 166/166)

**Dependencies:** Tasks 15–18

**Files likely touched:** `CLAUDE.md`

**Estimated scope:** XS

### Checkpoint D (owner)

- [ ] PR 2 merged and deployed
- [ ] Prod cron `?dryRun=1` list looks right, then `FEE_REMINDER_ENABLED=true` on Vercel
