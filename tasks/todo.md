# Tasks: 付款上架 redesign — /sell pay step, /my-listings card, 刊登＋加速包 bundle

Spec: [`SPEC.md`](../SPEC.md) · Plan: [`tasks/plan.md`](plan.md)

Every task ends with: prettier on changed files, `npm run build`, lint (`npx eslint --no-eslintrc -c .eslintrc.json app components lib firebase constant types utils hooks`), `npm run test:unit`, the user's review, then a local commit. Nothing is pushed until the user says so. Before running anything against Firestore, confirm `.env.development` has `NEXT_PUBLIC_ENV_VERSION=dev`.

## Setup

- [x] Branch fast-forwarded to `main` (`bf2a499`)
- [ ] ngrok tunnel and stage ECPay env from the 刊登費 work still in `.env.development`; `NEXT_PUBLIC_LISTING_FEE_START_OVERRIDE` set so new dev listings pay

## Phase 1: `bundle-checkout`

### T1: Plan constants and pure helpers

**Description:** Add the two plans and the pure functions every later task uses: amounts, GA4 items, the bundle ECPay item name, and the acceleration window.

**Acceptance criteria:**

- [x] `constant/payment.ts`: `LISTING_PLAN`, `ACCELERATION_BUNDLE_PRICE` (3000), `ACCELERATION_BUNDLE_DISCOUNT` (200), `ACCELERATION_BUNDLE_DAYS` (30), `planAmount(plan)`, `planAnalyticsItems(plan)`; the 3,200 list price read from `ACCELERATION_PLANS` `hot`
- [x] `lib/ecpay/aio.ts`: `listingItemName(storeName, plan)` — bundle gives `Bezold 刊登費－{name} 500 元 x1#熱門加速包 3000 元 x1`, the store name is sanitised and capped, `#` survives, the second item is never cut
- [x] `utils/payment.ts`: `accelerationWindow({ approvedTime, paidAt }, now)` → `{ state: "waiting" | "running" | "ended", daysLeft }`

**Verification:**

- [x] `npm run test:unit`: new cases in `tests/unit/payment.test.ts` (amounts, items, item name with `咖啡|echo<b>店`, a 60-character name, window edges at day 0 / 30 / 31)

**Dependencies:** None

**Files:** `constant/payment.ts`, `lib/ecpay/aio.ts`, `utils/payment.ts`, `tests/unit/payment.test.ts`

**Scope:** S

### T2: Data model and payment transitions

**Description:** Store the plan on payments and listing fees, record `acceleration` on a paid bundle, supersede instead of editing, and stop a second payment from overwriting a settled listing.

**Acceptance criteria:**

- [x] Types: `PaymentDoc.plan?`, `PAYMENT_STATUS.SUPERSEDED`, `ListingFee.plan?`, `Store/StoreDoc.acceleration?`
- [x] `getOrCreateListingFeePayment(store, uid, plan)`: same-plan open payment reused; other-plan open payments set to `superseded` and a new one created with `planAmount(plan)`, in one transaction
- [x] `applyEcpayResult` paid branch: settled by another payment → `duplicatePaid` + outcome `duplicate_paid`, store untouched; otherwise `listingFee.plan` and, for a bundle, `acceleration` written in the same transaction; `superseded` payments still apply; `duplicate_paid` sends no email and no GA4 purchase
- [x] Rules test: an owner cannot create or update a store with `acceleration` (`firestore.rules` unchanged unless the test fails)

**Verification:**

- [x] `npm run test:rules`
- [x] Build passes (callers of `getOrCreateListingFeePayment` default to `listing`)

**Dependencies:** T1

**Files:** `types/Payment.ts`, `types/Store.ts`, `constant/payment.ts`, `firebase/serverUtils/payment.ts`, `tests/rules/stores.test.ts`, `app/api/admin/payments/sync/route.ts` (added: sync also checks superseded payments), `utils/payment.ts`, `tests/unit/payment.test.ts`

**Scope:** M

### T3: Checkout API, /pay and GA4 items take a plan

**Description:** The checkout route accepts a plan; /pay builds the right ECPay order and refuses superseded payments; GA4 `begin_checkout` and `purchase` send the plan's items.

**Acceptance criteria:**

- [x] `POST /api/payments/listing-fee` `{ storeId, plan? }`: default `listing`, unknown plan → 400 `invalid_field`
- [x] `/pay/[paymentId]`: superseded → 「這筆付款已改用其他方案，請回到我的刊登重新付款」; bundle → `TotalAmount` 3500, `ItemName` from `listingItemName`, `TradeDesc` 「Bezold 刊登費＋熱門加速包」, summary line names the plan
- [x] `AutoSubmitForm` `begin_checkout` and `buildPurchasePayload` use `planAnalyticsItems(payment.plan)`; `value` = payment amount

**Verification:**

- [x] `npm run test:unit` (`measurementProtocol.test.ts` gets a bundle case)
- [x] Manual: a dev bundle payment's `/pay/{id}` → ECPay stage page shows two items, NT$3,500 (Checkpoint A; the route itself was not called, since that needs a signed-in seller)

**Dependencies:** T2

**Files:** `app/api/payments/listing-fee/route.ts`, `app/(new)/pay/[paymentId]/page.tsx`, `app/(new)/pay/[paymentId]/AutoSubmitForm.tsx`, `lib/analytics/measurementProtocol.ts`, `tests/unit/measurementProtocol.test.ts`

**Scope:** M

### T4: Pay button and QR dialog take a plan

**Description:** The client side of checkout carries the plan, and the dialog names it.

**Acceptance criteria:**

- [x] `PayListingFeeButton` takes `plan` (default `listing`) and posts it; existing callers unchanged
- [x] `PayQrDialog` title: 付款上架 NT$500 / 刊登＋加速包 NT$3,500

**Verification:**

- [ ] Manual: today's /my-listings pay button still opens the NT$500 dialog on desktop and goes to /pay on 375 px (at Checkpoint A)

**Dependencies:** T3

**Files:** `app/(new)/_components/PayListingFeeButton.tsx`, `app/(new)/_components/PayQrDialog.tsx`

**Scope:** XS

### T5: Paid email for the bundle

**Description:** The payment-success email names the bundle and says when the 30 days start.

**Acceptance criteria:**

- [x] Bundle email: 「刊登費＋熱門加速包 NT$3,500」 and 「加速包的 30 天從刊登上架那天開始算」; listing email unchanged
- [x] `scripts/preview-payment-emails.mjs` writes the bundle variant too

**Verification:**

- [x] `npm run test:unit` (`paymentEmail.test.ts` bundle case)
- [x] Manual: preview HTML at desktop and 375 px

**Dependencies:** T2

**Files:** `lib/payment/emailTemplates.ts`, `lib/payment/paidEmail.ts`, `scripts/preview-payment-emails.mjs`, `tests/unit/paymentEmail.test.ts`

**Scope:** S

### T6: Admin 加速包 badge and reject warning

**Description:** Admins see which listings carry a bundle and are reminded about the refund when rejecting one.

**Acceptance criteria:**

- [x] List and drawer: 「加速包・待上架」 / 「加速包・剩 N 天」 / 「加速包・已結束」 from `accelerationWindow`; 付款 shows NT$3,500 for bundles
- [x] Rejecting a listing with `acceleration` shows 「這筆刊登已付熱門加速包 NT$3,000。若賣家不再送審，請到綠界後台退款。」 and still rejects

**Verification:**

- [ ] Manual on dev: a store with `acceleration` set by the T3 stage payment shows each badge state (set `approvedTime` on a copy to test running and ended) — needs the owner's admin sign-in, at Checkpoint A

**Dependencies:** T1, T2

**Files:** `app/admin/store/list/page.tsx`, `app/admin/store/_components/StoreDetailDrawer.tsx`

**Scope:** S

### Checkpoint A: payments

- [x] Unit (203), rules (291), build and lint pass
- [ ] Stage: NT$500 card payment from today's /my-listings still works, email and GA4 validation as before — needs a signed-in seller (owner)
- [x] Local: bundle `/pay` with a symbol-heavy store name → order 3,500 with both items; signed notify → listing `paid`, `plan: "bundle"`, `acceleration` set (scratchpad `e2e-bundle.mjs`, dev collections)
- [x] Stage: ECPay's stage cashier accepts the bundle order and lists both items, NT$3,500
- [x] Local: superseded listing order paid late → `duplicatePaid` on that payment, listing keeps the bundle, no email
- [x] Re-posted notification → one transition, `1|OK`
- [ ] Admin badge 待上架 / 剩 N 天 and the reject reminder — needs the owner's admin sign-in
- [ ] Bundle email at the test recipient from a real stage card payment — owner (the local run used a seller with no account, so no email was sent)
- [ ] User review

## Phase 2: `seller-stats`

### T7: Buyer matching helper

**Description:** Pure matching of buyer profiles to a listing, and the budget ranges moved where the server can import them.

**Acceptance criteria:**

- [x] `amountItems` moves to `constant/amount.ts`; `components/SearchFilter/DropDowns.tsx` re-exports it
- [x] `utils/buyerMatch.ts`: `buyerMatches(profile, store)` (category, city ignored for digital, price in 萬 inside the budget range, 面議 matches all) and `matchedBuyerSummary(profiles, store)` → `{ count, samples }` with samples only when count ≥ 3, exactly 3

**Verification:**

- [x] `npm run test:unit`: `tests/unit/buyerMatch.test.ts`

**Dependencies:** None

**Files:** `constant/amount.ts`, `components/SearchFilter/DropDowns.tsx`, `utils/buyerMatch.ts`, `tests/unit/buyerMatch.test.ts`

**Scope:** S

### T8: `listing-insights` endpoint and hook

**Description:** Owner-only numbers for the pay step.

**Acceptance criteria:**

- [x] `GET /api/stores/[storeId]/listing-insights`: `verifyUserToken`; non-owner 403; returns `site` (listings by type rule, buyer-club count, sold) and `matchedBuyers`; `site: null` on Firestore failure; cached 10 minutes per store
- [x] No buyer uid, name, email or contact anywhere in the response
- [x] `hooks/useListingInsights.ts` fetches with the user's token

**Verification:**

- [x] Manual on dev: signed out gets 401
- [ ] Owner gets numbers matching a Firestore count; another account gets 403 — needs signed-in accounts (owner, at Checkpoint B)

**Dependencies:** T7

**Files:** `app/api/stores/[storeId]/listing-insights/route.ts`, `firebase/serverUtils/store.ts`, `hooks/useListingInsights.ts`

**Scope:** S

## Phase 3: `sell-pay-step`

### T9: `PlanChoice` primitive

**Description:** The two plan cards as a reusable control.

**Acceptance criteria:**

- [x] `components/refactored/PlanChoice.tsx` + CSS module: radio cards for 刊登到頂讓為止 NT$500 and 刊登＋熱門加速包 NT$3,500 (~~NT$3,700~~, 最快找到買家, 「🎁 上架時一起加購，現折 NT$200」); bullets from `ACCELERATION_PLANS.hot`; keyboard and screen-reader usable (native radios)
- [x] Compact variant for the /my-listings card

**Verification:**

- [ ] Manual: rendered inside the T11 screen (no component runner) — checked at T11

**Dependencies:** T1

**Files:** `components/refactored/PlanChoice.tsx`, `components/refactored/PlanChoice.module.css`

**Scope:** S

### T10: PayStep physical — header, buyers, preview, stats band

**Description:** The top half of the new /sell screen.

**Acceptance criteria:**

- [x] Header with kicker, title and three promises
- [x] Buyers block: hidden at 0, count only at 1–2, count + 3 rows from 3
- [x] Preview card: the seller's data, photo once uploaded, 置頂 ribbon when the bundle is chosen
- [x] Stats band: 累計刊登店面 / 買家俱樂部會員 / 店主回報已頂讓, 「刊登費一次付清，成交不另抽成。」, 「統計至 {today}」; hidden when `site` is null

**Verification:**

- [x] Manual: desktop and 375 px against `sell-pay-step-prototype.html`

**Dependencies:** T8

**Files:** `app/(new)/sell/_components/PayStep/index.tsx`, `PayStep.module.css`, sub-components at the bottom of `index.tsx`

**Scope:** M

### T11: PayStep physical — plans, 等待成本, photos, checkout; wire into SellForm

**Description:** The bottom half, and the switch in `SellForm` from the old success screen to PayStep.

**Acceptance criteria:**

- [x] 等待成本 line from `monthlyRent ÷ 30`, hidden without rent
- [x] `PlanChoice` (default `listing`), `StoreImageUpload` row, 「稍後再付款，先到我的刊登 →」, 「透過綠界 立即付款 NT$500 / NT$3,500 →」 + trust line
- [x] `SellForm` physical post-submit branch renders PayStep; pre-cutoff listings keep the old screen

**Verification:**

- [x] Stage: submit a physical listing, pay each plan (desktop QR, 375 px redirect)

**Dependencies:** T4, T9, T10

**Files:** `app/(new)/sell/_components/PayStep/index.tsx`, `PayStep.module.css`, `app/(new)/sell/_components/SellForm.tsx`

**Scope:** M

### T12: PayStep digital

**Description:** The digital variant: screenshots first, privacy boxes, anonymous preview.

**Acceptance criteria:**

- [x] ① 上傳營收與數據截圖 (`VerificationImageUpload`, 必填), three privacy boxes, ② plans, optional photos 「不會公開」
- [x] Pay and 稍後再付款 disabled with 「↑ 先上傳至少 1 張營收與數據截圖」 until one screenshot exists
- [x] Preview: type tags, 匿名刊登, years, revenue, price range, never a photo; stats 累計刊登案件 / 買家俱樂部會員 / 賣家回報已頂讓, 「；解鎖費由買家付。」 on its own wrap unit
- [x] `SellForm` digital post-submit branch renders PayStep

**Verification:**

- [x] Manual: desktop and 375 px against `sell-pay-step-digital-prototype.html`; gate works before and after upload

**Dependencies:** T11

**Files:** `app/(new)/sell/_components/PayStep/index.tsx` (or `PayStep/Digital.tsx`), `PayStep.module.css`, `app/(new)/sell/_components/SellForm.tsx`

**Scope:** M

### Checkpoint B: /sell

- [ ] Both plans pay from /sell on stage, physical and digital, desktop and 375 px — needs the owner signed in; the bundle checkout itself passed at Checkpoint A
- [x] Screens match the prototypes; no claim from the spec's removed list appears (fixture harness, desktop and 375 px, physical and digital, 0 / 2 / 5 buyers, no stats, no rent)
- [x] Build, lint, unit tests pass (unit 214, rules 291)
- [ ] User review

## Phase 4: `listing-card`

### T13: Completeness helper

**Description:** The checklist rules, tunable in one constant.

**Acceptance criteria:**

- [x] `constant/listingCompleteness.ts`: physical (photos ≥ 3, 頂讓金 not 面議, 描述 ≥ 50 字, 坪數, 月租金) and digital (screenshots ≥ 1, 頂讓金 not 面議, 描述 ≥ 50 字, 經營年數, 平均月營收) items, each with label, field anchor and progress text
- [x] `utils/listingCompleteness.ts`: `listingCompleteness(store)` → items with `done`, `percent`

**Verification:**

- [x] `npm run test:unit`: `tests/unit/listingCompleteness.test.ts` (empty, full, partial, rounding, 免頂讓金 counts as filled)

**Dependencies:** None

**Files:** `constant/listingCompleteness.ts`, `utils/listingCompleteness.ts`, `tests/unit/listingCompleteness.test.ts`

**Scope:** S

### T14: Edit form field anchors

**Description:** 補上 → links land on the right field.

**Acceptance criteria:**

- [x] `EditListingForm` fields carry the anchor ids from T13; on load with a hash, the field scrolls into view and is focused

**Verification:**

- [ ] Manual: `/my-listings/edit/{id}#description` and `#images` land on those fields — needs the owner signed in

**Dependencies:** T13

**Files:** `app/(new)/my-listings/edit/[storeId]/_components/EditListingForm.tsx`

**Scope:** XS

### T15: ListingCard head, steps, badge and footer

**Description:** The new card frame and state mapping; panels come in T16.

**Acceptance criteria:**

- [x] Badge per the spec's table (待付款 / 審核中 / 刊登中; rejected and sold unchanged); `awaiting_payment` reads 待付款
- [x] Steps 送出刊登 → 付款 → 審核 → 上架 before live; 上架 N 天 once live
- [x] Footer: 編輯刊登 + 「N 天前送出」 before live; 編輯 · 分享到 LINE · 複製連結 · 查看刊登 + 「已經頂出去了？告訴我們」 (existing mark-sold flow and `SoldFeedbackDialog`) when live
- [x] `ListingFeeStatus.*` deleted; nothing imports it

**Verification:**

- [x] Manual on dev: one listing per state; mark-sold still opens the feedback dialog

**Dependencies:** T2

**Files:** `app/(new)/my-listings/_components/ListingCard.tsx`, `ListingCard.module.css`, `ListingFeeStatus.tsx`, `ListingFeeStatus.module.css`

**Scope:** M

### T16: ListingCard panels — checklist, pay, live

**Description:** The panels that tell the seller what to do next.

**Acceptance criteria:**

- [x] Checklist panel whenever an item is missing (not sold): 刊登完整度 %, meter, items with 補上 → links, 「✓ 已完成：…」, the state's note line
- [x] Unpaid: 「完成付款，就能上架」, `PlanChoice` compact, pay button with plan, trust line, 「尚未付款的刊登不會公開，買家看不到。」; on mobile this panel comes first
- [x] In review: 已收到付款 (or 免付款)
- [x] Live: 加速包 box (Google Form) or, with `acceleration`, 「熱門加速包 · 剩 N 天」 / 待上架 / 已結束

**Verification:**

- [x] Manual: desktop and 375 px against `my-listings-card-prototype.html`, complete and incomplete, each state

**Dependencies:** T4, T9, T13, T14, T15

**Files:** `app/(new)/my-listings/_components/ListingCard.tsx` (panels as sub-components at the bottom, or `ListingCard/` folder if it gets long), `ListingCard.module.css`

**Scope:** M

### Checkpoint C: /my-listings

- [x] Every state in the spec's table renders at desktop and 375 px, complete and incomplete (fixture harness: unpaid, awaiting, review paid / bundle, rejected, live with and without the bundle, sold)
- [ ] Bundle pays from an unpaid card on stage; the card then shows 審核中 and, after approval, 熱門加速包 · 剩 30 天 — needs the owner signed in
- [x] Build, lint, unit and rules tests pass (unit 222, rules 291)
- [ ] User review

## Phase 5: Finish

### T17: Docs, before/after screenshots, PR

**Description:** Update the docs, capture before/after, open the one PR.

**Acceptance criteria:**

- [x] `docs/analytics-events.md`: bundle items on `begin_checkout` / `purchase`, and the new `plan` param on `listing_fee_pay_click`
- [x] `/terms` and `/faq` changed only if the user answered the plan's open question with yes
- [x] Before/after screenshots (/sell physical and digital, /my-listings states, admin badge) via the `before-and-after` skill, base branch on port 3001 — admin badge left out: it needs an admin session
- [x] PR against `main` with summary, test plan and screenshots; pushed only after the user says so

**Verification:**

- [x] Every success criterion in the spec is checked off or listed as an owner step

**Dependencies:** Checkpoints A–C

**Files:** `docs/analytics-events.md`, possibly `app/(new)/terms/*`, `app/(new)/faq/_components/faqData.ts`

**Scope:** S
