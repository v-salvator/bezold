# Spec: 刊登費 — NT$500 listing fee through ECPay AIO

Status: approved assumptions and open questions resolved (2026-11-29). Decisions below come from the Q&A in the session that wrote this spec.

## Objective

Each listing costs a one-time **NT$500** to go live. Creating and editing a listing stay free and unlimited. Every seller edit still sends the listing back to `pending` (today's behaviour). An unpaid listing can be created and edited, but admins only approve paid (or waived) listings. Payment runs through ECPay AIO: the seller picks a method on ECPay's page, and ECPay's server-to-server notification is the only thing that marks a listing paid.

### User stories

- **Seller, after /sell:** the success screen offers 「付款上架 NT$500」. Paying is optional at that moment; the listing is saved either way.
- **Seller, /my-listings:** each card shows the fee state: 未付款 (with a pay button), 待繳費 (ATM or 超商 code issued, not paid yet, with the code and deadline), 已付款, or 免付款.
- **Seller on desktop:** the pay button opens a dialog with a QR code to pay on a phone, plus 「在這台電腦付款」.
- **Admin:** the store list and the detail drawer show the fee state. Approving an unpaid listing is blocked; the admin can mark it 免付款 instead (promos, exceptions).
- **Admin:** a 「重新查詢付款」 button re-checks a pending payment with ECPay when a notification went missing.

### Decisions

| Topic             | Decision                                                                                                                                             |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Price             | NT$500, one payment per listing, valid for the life of the listing (re-edits, rejection and resubmission included)                                   |
| Who pays          | Listings created on or after **2026-12-01 00:00 Taiwan time**. Every listing created earlier is exempt (免付款) in any status                        |
| Disclosure        | /sell, `/terms` and `/faq` all state the fee, updated in this work                                                                                   |
| QR code           | Add the `qrcode` dependency: a PNG route for emails and the desktop dialog both use it                                                               |
| Emails            | 付款成功信 on every paid listing; 未付款提醒信 once automatically 3 days after listing, and any time an admin sends it (see Emails)                  |
| Callback testing  | Locally through a tunnel only; Vercel preview deployments are not used for ECPay callbacks                                                           |
| Edits             | Free and unlimited; each edit still returns the listing to `pending`                                                                                 |
| Enforcement       | Admin approval is the gate (human review + approve button blocked in the admin UI). No change to what sellers may write                              |
| Payment methods   | `ChoosePayment=ALL`: credit card, ATM, WebATM, 超商代碼/條碼 now; TWQR appears on ECPay's page once the owner gets it activated, with no code change |
| Invoice / receipt | None in v1 (individual-seller account). Bezold sends its own payment-success email                                                                   |
| Refunds           | Manual, in the ECPay merchant backend                                                                                                                |

### Assumptions (confirmed)

1. The fee applies to both physical and digital listings.
2. A paid listing that is later rejected stays paid; resubmitting costs nothing.
3. Admins can waive the fee per listing.
4. Dev uses ECPay stage with the public test merchant `3002607`; production uses merchant `3165054` (individual seller, credit + non-credit enabled, 30-day cap NT$200,000).

### Out of scope

API refunds, invoices or receipts, the 頂讓加速包 payment (built to reuse this later), TWQR activation (the owner applies in the ECPay backend), a price-editing UI.

## Tech Stack

Next.js 14 App Router (route handlers + server components), TypeScript, Firebase Admin SDK (Firestore transactions), Firebase client SDK for seller and admin UI, Brevo for email, Node 24. ECPay AIO (CMV-SHA256 protocol), no ECPay SDK (PHP only).

## Design

### Data

**Store** — one new field, written only by the Admin SDK or an admin:

```ts
// types/payment.ts
export type ListingFeeStatus = "awaiting_payment" | "paid" | "waived";

export interface ListingFee {
  status: ListingFeeStatus; // field absent = unpaid
  paymentId?: string;
  paidAt?: Timestamp;
  // * ATM / 超商: what the seller needs to pay, shown on /my-listings
  paymentInfo?: {
    paymentType: string; // e.g. ATM_LAND, CVS_CVS
    bankCode?: string;
    account?: string; // ATM virtual account
    paymentNo?: string; // 超商代碼
    expireDate: string; // yyyy/MM/dd HH:mm:ss, Taiwan time
  };
  waivedBy?: string; // admin uid
}
```

`listingFee` stays out of `sellFormKeys()` and `ownerEditableKeys()`, so sellers can never set it. Admin-only fields need no rule change (CLAUDE.md), but tests prove the denial.

**Store** — a second admin-only field tracks reminders:

```ts
export interface ListingFeeReminder {
  autoSentAt?: Timestamp; // the day-3 cron sent it
  lastSentAt: Timestamp; // last send, auto or manual
  sentCount: number;
  lastError?: string; // e.g. no_email
}
```

**Payments** — new collection `COLLECTIONS.PAYMENT` (`mockPayment` / `prodPayment`), Admin SDK only (the catch-all deny rule already covers it). Doc id = `paymentId`, 20 random characters, unguessable.

| Field                                                                        | Notes                                                               |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| `purpose`                                                                    | `"listing_fee"` (later `"acceleration"`)                            |
| `storeId`, `uid`                                                             | who pays for what                                                   |
| `amount`                                                                     | from `LISTING_FEE_AMOUNT` on the server, never from the client      |
| `status`                                                                     | `pending` → `awaiting_payment` → `paid`, or `failed`                |
| `merchantTradeNos`                                                           | one per checkout attempt (ECPay rejects a reused `MerchantTradeNo`) |
| `tradeNo`, `paymentType`, `paymentDate`, `simulatePaid`, `rtnCode`, `rtnMsg` | from the last ECPay notification                                    |
| `createTime`, `updateTime`                                                   | server timestamps                                                   |

Lookups: by `merchantTradeNos` (array-contains, single-field index) and by `storeId` + `status` (equality only). No composite index needed; if one turns out to be, add it to `firestore.indexes.json` for both collections.

### Flow

```
Seller ──POST /api/payments/listing-fee {storeId}──▶ server: create/reuse payment ──▶ {paymentId}
   │
   ├─ mobile ──▶ /pay/{paymentId}
   └─ desktop ─▶ dialog: QR of {APP_URL}/pay/{paymentId}  +  「在這台電腦付款」 ──▶ /pay/{paymentId}

/pay/{paymentId} (server) ── new MerchantTradeNo + CheckMacValue ──▶ auto-submit form ──▶ ECPay AioCheckOut/V5
                                                                                           │
ECPay ──POST PaymentInfoURL (ATM/超商 code issued)──▶ /api/payments/ecpay/payment-info  → awaiting_payment
ECPay ──POST ReturnURL (paid)───────────────────────▶ /api/payments/ecpay/notify        → paid + email
ECPay page ──「返回商店」── ClientBackURL ──▶ /my-listings (reads store.listingFee; never trusted as proof)
```

1. **Start checkout** — `POST /api/payments/listing-fee`, `verifyUserToken`. Checks: the caller owns the store; the store was created on or after `LISTING_FEE_START`; status is `pending`, `approved` or `rejected`; `listingFee` is absent or `awaiting_payment`. Reuses the store's open payment, else creates one. Returns `{ paymentId }`.
2. **Pay page** — `app/(new)/pay/[paymentId]/page.tsx`, server-rendered, `noindex`, no sign-in needed (the phone that scans the QR is usually signed out; the id is the capability). If the payment is already paid it says so. Otherwise it appends a fresh `MerchantTradeNo` (`BZ` + `yyMMddHHmmss` + 6 random alphanumerics = 20 chars). It stays opaque: no store id inside (a Firestore id alone is 20 characters, ECPay's limit), and code never parses anything out of it. It builds the AIO params and renders a form that submits itself to ECPay. Never an iframe. In the LINE in-app browser (user agent contains `Line/`) it shows 「請用瀏覽器開啟」 instead, since ECPay fails in that WebView.
3. **AIO params** — `ChoosePayment=ALL`, `TotalAmount=500`, `ItemName`, `TradeDesc`, `ReturnURL`, `PaymentInfoURL`, `ClientBackURL={APP_URL}/my-listings`, `CustomField1=paymentId`, `CustomField2=storeId`, `MerchantTradeDate` in UTC+8, `EncryptType=1`.
   - `ItemName` = `Bezold 刊登費－{storeName}`, so ECPay's payment page and backend orders show which listing it is. The store name is cleaned first by `sanitizeItemText()` in `lib/ecpay/aio.ts`: strip HTML tags, control characters, the symbols `|`, `;`, `&`, `<`, `>`, the backtick and any other symbol ECPay rejects; drop words ECPay's WAF blocks (`echo`, `curl`, `cmd`, `ping` and the rest of the list in the ECPay docs); cut to 50 characters on a character boundary so no multibyte character is split. If nothing is left, it is plain `Bezold 刊登費`.
   - `CustomField1` (paymentId) and `CustomField2` (storeId) come back unchanged in every notification and `QueryTradeInfo` response. The notify route checks that `CustomField2` matches the payment's `storeId` as one more consistency check; lookups still go by `MerchantTradeNo`.
   - No `OrderResultURL`: after a phone payment the return can open a different browser where the seller is signed out, so the result page proves nothing.
4. **ReturnURL** — `POST /api/payments/ecpay/notify` (form-urlencoded):
   - Verify `CheckMacValue` (timing-safe). Invalid → 400, nothing written.
   - Find the payment by `MerchantTradeNo`; check `MerchantID` and that `TradeAmt` equals the stored amount.
   - In one Firestore transaction: record the notification; if `RtnCode === "1"` and the payment is not paid yet → payment `paid`, store `listingFee = { status: "paid", paidAt, paymentId }`. `SimulatePaid === "1"` counts as paid only when `NEXT_PUBLIC_ENV_VERSION === "dev"`.
   - Reply `200 text/plain` with exactly `1|OK` once recorded, whatever the `RtnCode`. ECPay resends up to 4 times on anything else, and every write is idempotent.
   - Then send the payment-success email (Brevo, seller's account email; in dev only to the test recipient). A failed email never changes the reply.
   - Finish within ECPay's 10-second limit.
5. **PaymentInfoURL** — `POST /api/payments/ecpay/payment-info`: same verification; `RtnCode` `"2"` (ATM) or `"10100073"` (超商) → payment and store go to `awaiting_payment` with `paymentInfo`. Reply `1|OK`.
6. **Missed notification** — `POST /api/admin/payments/sync` `{ storeId }`, `verifyAdminToken`: finds the listing's latest payment (a missed notification leaves the listing without a `paymentId`) and calls `QueryTradeInfo/V5` for its latest `MerchantTradeNo`s and applies the same transition (`TradeStatus "1"` = paid). ECPay asks to query card and TWQR payments 10+ minutes after paying, and ATM/超商 only through the notification.
7. **Admin gate** — `app/admin/store/list/page.tsx` and `StoreDetailDrawer.tsx`: a 付款 column/badge; 「✓ 通過」 disabled for unpaid listings with a tooltip; a 「免付款」 action writes `listingFee = { status: "waived", waivedBy }`.
8. **Listings before 12/1** — `scripts/backfill-listing-fee.mjs` (Admin SDK, `--dry-run` by default) sets `listingFee = { status: "waived" }` on every listing whose `createTime` is before `2026-12-01T00:00:00+08:00`, whatever its status. It skips listings that already have `listingFee`, so it can be re-run. The owner runs it after the deploy, dev first. The cutoff lives in `constant/payment.ts` (`LISTING_FEE_START`), and the start-checkout route refuses listings created before it, so a listing the script missed can never be charged.

### Emails

Both emails reuse the follow-up email look (`lib/followUp/emailTemplates.ts`: header image, info cards, buttons, sign-off, footer). The shared pieces move to `lib/email/layout.ts` so the follow-up, sold-confirmation and payment emails all import them. Both send through `sendEmail()` in `lib/email/brevo.ts` from hello@bezold.com.tw to the seller's account email; in dev every send goes to `FOLLOW_UP_TEST_RECIPIENT` and refuses to run without it. Both end with the 「關於 Bezold」 card: four counts (店面刊登, 數位資產, 覆蓋縣市, 已頂讓) read from Firestore at send time with aggregate queries, reusing helpers like `countListedPhysicalStores()`; if the counts fail, the card is left out rather than the email.

**付款成功信** (`listingFeePaidEmail`, Brevo tag `listing-fee-paid`)

- Sent once per payment, right after the paid transition in the notify route (or the admin sync). `paidEmailSentAt` on the payment doc stops a resent notification from sending it twice.
- Content as in the 2026-11-29 mockup: ✓ 付款成功 NT$500; greeting with the seller's name; 付款明細 card (店家名稱, 項目 頂讓刊登, 金額, 付款日期 from `PaymentDate`, 付款方式 mapped from `PaymentType`: `Credit_CreditCard` → 信用卡, `ATM_*` → 綠界 ATM, `WebATM_*` → 網路 ATM, `CVS_*` → 超商代碼, `BARCODE_*` → 超商條碼, `ApplePay` → Apple Pay, `TWQR_OPAY` → TWQR); 接下來 (上架 within 24 hours, reply to this email with questions).
- 熱門加速包 card with the mockup's own copy (NT$3,200, 預估 100 位以上, NT$1,000 service + NT$2,200 Google ads, 圖文及短影片素材免費製作) and a 「了解熱門加速包」 button to `/acceleration`. This copy lives in the email template, not in `ACCELERATION_PLANS`, so updating a plan means updating the email too.

**未付款提醒信** (`listingFeeReminderEmail`, Brevo tag `listing-fee-reminder`)

- Who gets it: listings created on or after `LISTING_FEE_START`, status `pending` or `rejected`, `listingFee` absent or `awaiting_payment`. Never paid, waived, sold or draft listings.
- Content as in the mockup: greeting; 待付款明細 card (店家名稱, 項目, 金額, 申請日期 = `createTime`); 線上付款 card with 「前往付款 NT$500」, the QR code, the payment-method list (from a constant, so TWQR is added there once activated) and the ATM 3-day note; 若您已經完成付款，請忽略這封信.
- **Changed from the mockup:** the button, the printed link and the QR all point to Bezold's `{APP_URL}/pay/{paymentId}`, not an ECPay 收款連結 (`p.ecpay.com.tw/…`). A 收款連結 is made by hand in the ECPay backend, has no API, and cannot tell us which listing paid. The QR image is `{APP_URL}/api/payments/{paymentId}/qr.png` (Gmail does not show `data:` images), plain black on white, without the ECPay logo.
- **Changed from the mockup:** the 「如何付款」 steps drop 「備註欄寫上稱呼與店家名稱」 and 「回覆這封信告訴我們」, because payment is matched automatically. The last step becomes 「付款完成後，您會收到付款成功通知信」.
- The email creates or reuses the store's open payment (same function as the checkout route), so its link stays valid: every visit to `/pay/{paymentId}` makes a fresh `MerchantTradeNo`.
- **Automatic:** `GET /api/cron/listing-fee-reminder`, daily via `vercel.json` (`0 2 * * *`, 10:00 Taiwan time, like the follow-up cron). Sends to eligible listings created at least 3 days ago that never got a reminder (`listingFeeReminder` absent; a manual send counts). Guards copied from the follow-up cron: `Authorization: Bearer $CRON_SECRET`, kill switch `FEE_REMINDER_ENABLED=true`, `?dryRun=1` lists recipients and writes nothing, `FEE_REMINDER_MAX_PER_RUN` (default 100). The query reads stores with `createTime >= LISTING_FEE_START` (single-field range, no composite index) and filters status, fee and reminder state in code.
- **Manual:** 「寄送付款提醒」 in `StoreDetailDrawer.tsx` → `POST /api/admin/payments/reminder` `{ storeId }`, `verifyAdminToken`. Same eligibility minus the 3-day wait. The drawer shows `lastSentAt` and `sentCount` and asks for confirmation before sending.
- No seller email on the account → record `lastError: "no_email"`, skip, show it in the drawer.

### Files

```
constant/payment.ts                         LISTING_FEE_AMOUNT, LISTING_FEE_START, PAYMENT_STATUS, LISTING_FEE_STATUS
types/payment.ts                            Payment, ListingFee (+ Store.listingFee)
lib/ecpay/config.ts                         env → merchant id, keys, stage/prod endpoints (server-only)
lib/ecpay/checkMacValue.ts                  ecpayUrlEncode + SHA256, timing-safe verify (no imports, testable)
lib/ecpay/aio.ts                            buildCheckoutParams, newMerchantTradeNo, sanitizeItemText, queryTradeInfo, parseNotify
firebase/serverUtils/payment.ts             create/reuse payment, transitions in transactions
lib/email/layout.ts                         shared email pieces moved out of lib/followUp/emailTemplates.ts
lib/payment/emailTemplates.ts               listingFeePaidEmail, listingFeeReminderEmail
lib/payment/reminder.ts                     eligibility + send + record (cron and admin route share it)
app/api/payments/[paymentId]/qr.png/route.ts  PNG QR of {APP_URL}/pay/{paymentId} (qrcode)
app/api/cron/listing-fee-reminder/route.ts
app/api/admin/payments/reminder/route.ts
vercel.json                                 second cron
scripts/preview-payment-emails.mjs          renders both emails to HTML files for review
app/api/payments/listing-fee/route.ts
app/api/payments/ecpay/notify/route.ts
app/api/payments/ecpay/payment-info/route.ts
app/api/admin/payments/sync/route.ts
app/(new)/pay/[paymentId]/page.tsx          + AutoSubmitForm.tsx (client)
app/(new)/my-listings/_components/          ListingFeeBadge, PayListingFeeButton, PayQrDialog
app/(new)/sell/_components/SellForm.tsx     success screen CTA + fee note before submit
app/(new)/terms, app/(new)/faq              fee wording (NT$500, from 2026-12-01, paid before approval, refunds by request)
app/admin/store/list/page.tsx, _components/StoreDetailDrawer.tsx
firebase/constants.ts                       COLLECTIONS.PAYMENT
scripts/backfill-listing-fee.mjs
tests/rules/stores.test.ts, firestore.test.ts
docs/analytics-events.md                    listing_fee_pay_click, listing_fee_qr_open
```

### Environment (server-only, never `NEXT_PUBLIC_`)

| Var                               | Dev                      | Prod                                     |
| --------------------------------- | ------------------------ | ---------------------------------------- |
| `ECPAY_MERCHANT_ID`               | `3002607`                | `3165054`                                |
| `ECPAY_HASH_KEY`, `ECPAY_HASH_IV` | ECPay's public test keys | from 系統介接設定 (owner sets on Vercel) |
| `ECPAY_STAGE`                     | `true`                   | `false`                                  |
| `ECPAY_CALLBACK_BASE_URL`         | ngrok URL                | unset → `NEXT_PUBLIC_APP_URL`            |
| `FEE_REMINDER_ENABLED`            | `true` to send           | `true` once checked with `?dryRun=1`     |
| `FEE_REMINDER_MAX_PER_RUN`        | optional                 | optional (default 100)                   |

## Commands

```bash
nvm use
npm run dev
npm run build
npx eslint --no-eslintrc -c .eslintrc.json app components lib firebase constant types utils
npm run test:rules
npx prettier --write <changed files>
ngrok http 3000 --url=<your-ngrok-static-domain>   # public URL for ECPay callbacks in dev
node scripts/backfill-listing-fee.mjs --dry-run
node scripts/preview-payment-emails.mjs        # writes both emails as HTML for review
curl -H "Authorization: Bearer $CRON_SECRET" "http://localhost:3000/api/cron/listing-fee-reminder?dryRun=1"
```

## Code Style

Follows CLAUDE.md (CSS Modules for paint, Tailwind for layout, `cn()`, readable names, `COLLECTIONS.*`, no `undefined` in writes, prettier). Route handlers follow `app/api/sold-feedback/route.ts`:

```ts
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const form = Object.fromEntries(new URLSearchParams(await request.text()));
  if (!verifyCheckMacValue(form)) {
    return new NextResponse("0|CheckMacValue error", { status: 400 });
  }
  await recordEcpayNotification(form); // transaction, idempotent
  return new NextResponse("1|OK", {
    status: 200,
    headers: { "Content-Type": "text/plain" },
  });
}
```

## Testing Strategy

- **Rules tests** (`npm run test:rules`): a seller cannot create a listing with `listingFee`; an owner cannot add or change `listingFee` on update; nobody can read or write `payments` from the client; existing owner edits still pass.
- **CheckMacValue**: check `lib/ecpay/checkMacValue.ts` locally against the ECPay skill's `test-vectors/checkmacvalue.json` (`.claude/skills/ecpay`). The vectors stay out of the repo (ECPay's license forbids redistribution).
- **Stage end-to-end** (dev server + tunnel, merchant `3002607`):
  - Credit card `4311-9522-2222-2222`, 3D code `1234` → notify arrives, listing shows 已付款, email goes to the test recipient.
  - ATM → listing shows 待繳費 with the account; 模擬付款 in the stage backend → 已付款.
  - Re-post the same notification → still one paid transition, still `1|OK`.
  - Tampered `CheckMacValue` → 400, nothing written. Wrong `TradeAmt` → not paid.
  - A store named with symbols and a blocked word (e.g. `咖啡|echo<b>店`) → ECPay accepts the order and shows a cleaned `ItemName`; the callback's `CustomField2` equals the storeId.
  - Reload `/pay/{id}` → new `MerchantTradeNo`, ECPay accepts it.
  - A listing created before 2026-12-01 → shows 免付款 after the backfill; `POST /api/payments/listing-fee` refuses it.
  - Admin: approve blocked while unpaid; 免付款 unblocks; 重新查詢付款 picks up a paid order.
  - Paid → exactly one 付款成功信 at the test recipient, even after the notification is re-posted.
  - Reminder cron `?dryRun=1` lists only eligible listings (3+ days old, pending/rejected, unpaid, never reminded); a real run sends once and a second run sends nothing.
  - Admin 「寄送付款提醒」 sends, and the drawer shows the time and count.
  - Scanning the reminder's QR on a phone opens `/pay/{paymentId}` and reaches ECPay.
- **Email review:** `scripts/preview-payment-emails.mjs` output checked in a browser at desktop and 375 px widths, then one real send of each to the test recipient checked in Gmail (images, QR, buttons).
- **Production smoke test** (owner): one real NT$500 card payment on a test listing, then refund it in the ECPay backend.

## Boundaries

- **Always:** verify `CheckMacValue` timing-safe before reading anything else; take the amount from the server constant; reply exactly `1|OK` with HTTP 200; make every payment transition idempotent inside a transaction; keep ECPay keys in server-only env vars; use `COLLECTIONS.*`; run prettier; add rules tests with any rules change.
- **Ask first:** adding any dependency beyond `qrcode`; changing email copy beyond the mockups; changing the price or the 12/1 cutoff; running the backfill on prod; switching any environment to the prod merchant; anything in the ECPay merchant backend.
- **Never:** send a reminder to a paid, waived or pre-12/1 listing; send more than one automatic reminder per listing; commit HashKey/HashIV or the ECPay skill files; prefix ECPay secrets with `NEXT_PUBLIC_`; embed ECPay in an iframe; mark a listing paid from the client, `ClientBackURL` or the browser return; count `SimulatePaid=1` as paid in prod; send fake notifications to the prod endpoint; fill in ECPay's 「允許的IP」 (Vercel egress IPs change); let sellers write `listingFee`.

## Success Criteria

1. A seller can pay NT$500 for an unpaid listing from /sell's success screen and from /my-listings, on mobile directly and on desktop via QR or 「在這台電腦付款」.
2. Within seconds of ECPay's notification, the listing shows 已付款 on /my-listings and in the admin list, and the seller gets the email.
3. ATM/超商 payments show 待繳費 with the code and deadline, then 已付款 after payment.
4. Admins cannot approve an unpaid listing; 免付款 lets them; 重新查詢付款 recovers a missed notification.
5. Duplicate, tampered or wrong-amount notifications never produce a second or false paid state.
6. Editing stays free and unlimited, still returns the listing to `pending`, and never resets `listingFee`.
7. Every listing created before 2026-12-01 (Taiwan time) shows 免付款 and can be approved; the API refuses to start a payment for one.
8. /sell, `/terms` and `/faq` state the NT$500 fee before a seller submits.
9. A paid listing's seller gets exactly one 付款成功信; an unpaid, eligible listing gets exactly one automatic 未付款提醒信 on day 3, and admins can send more by hand.
10. Every link and QR in the reminder leads to `/pay/{paymentId}` for that listing; paying through it marks that listing paid.
11. `npm run build`, lint and `npm run test:rules` pass; stage end-to-end checks above all pass.

## Resolved Questions (2026-11-29)

1. **Listings that exist at launch:** only listings created on or after 2026-12-01 pay; everything earlier is 免付款 in any status.
2. **Telling sellers:** /sell, `/terms` and `/faq` change in this work.
3. **QR library:** `qrcode` is approved (replaces the earlier `qrcode.react` choice; it also makes the email PNG).
4. **Reminder rules:** one automatic reminder on day 3; pending and rejected listings both get it; admins can send more.
5. **Accelerate copy in the success email:** keep the mockup's wording (預估 100 位以上), separate from `ACCELERATION_PLANS` (55–130 人).
6. **Callback testing:** local tunnel only; no ECPay callbacks on Vercel previews.

## Launch Note

Listings created from 2026-12-01 until this ships have no way to pay yet. Admins should hold them in `pending` (or waive them) until the deploy; once it is live, their sellers see 未付款 and can pay.
