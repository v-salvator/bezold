# Spec: 付款上架 redesign — /sell pay step, /my-listings card, 刊登＋加速包 bundle

Status: draft for review (2026-12-08). Decisions come from the prototype review in the session that wrote this spec. Prototypes (session scratchpad, not in the repo): `sell-pay-step-prototype.html`, `sell-pay-step-digital-prototype.html`, `my-listings-card-prototype.html`.

The previous spec (NT$500 刊登費 through ECPay AIO, 2026-11-29) has shipped; its design still describes the payment code this work builds on.

## Objective

Turn "pay NT$500" from a side callout into the main step of listing, and make /my-listings tell each seller what is left to do.

- **/sell, after submit:** one screen that shows who is looking (matching buyer-club members), what Bezold has done (site stats), and two plans: 刊登 NT$500, or 刊登＋熱門加速包 NT$3,500 (NT$500 + NT$3,200, 現折 NT$200). Digital listings upload their verification screenshots first.
- **/my-listings card:** a 4-step tracker until the listing is live, a 刊登完整度 checklist whenever information is missing, the same two-plan pay panel while unpaid, and 上架 N 天 plus the 加速包 box once live.
- **Bundle:** one ECPay order pays both the listing fee and 熱門加速包. The admin starts the acceleration by hand; it runs 30 days from approval.

### User stories

- **Seller, /sell:** after the form, I see how many buyers want a business like mine, pick a plan, and pay through ECPay (QR on desktop, direct on mobile), or choose 「稍後再付款」 and go to /my-listings.
- **Seller, digital asset:** I must upload at least one 營收與數據截圖 before I can pay or leave the step.
- **Seller, /my-listings, unpaid:** the card says 待付款, shows the steps, and offers both plans.
- **Seller, /my-listings, paid and in review:** 審核中, with what I can still improve while I wait.
- **Seller, /my-listings, live:** 刊登中 · 上架 N 天, the checklist if anything is missing, and the 加速包 upsell (or the running 加速包 if I bought the bundle).
- **Admin:** the store list and drawer show a 加速包 badge on bundle listings, with whether the 30 days have started and how many remain.

### Capability map

| Module id         | Responsibility                                                                                                           | Depends on                        |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------ | --------------------------------- |
| `bundle-checkout` | Plan choice on checkout; NT$3,500 bundle order; paid notification records `acceleration`; admin badge; emails and /pay   | existing 刊登費                   |
| `seller-stats`    | Site stats (累計刊登, 買家俱樂部會員, 已頂讓) and the matched-buyer count for one listing, behind an owner-only endpoint | —                                 |
| `sell-pay-step`   | The /sell post-submit screen, physical and digital                                                                       | `bundle-checkout`, `seller-stats` |
| `listing-card`    | The /my-listings card redesign, completeness checklist, removal of the 待繳費 block                                      | `bundle-checkout`                 |

Build order: `bundle-checkout`, `seller-stats` → `sell-pay-step`, `listing-card`. Ships as **one PR**, one commit per module.

### Decisions

| Topic                       | Decision                                                                                                                                                    |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Plans                       | `listing` NT$500; `bundle` NT$3,500 = 刊登費 500 + 熱門加速包 3,000 (list price 3,200, 現折 200 when bought with the listing)                               |
| Where the bundle is offered | /sell pay step **and** the unpaid /my-listings card. Live, already-paid listings keep today's 加速包 path (Google Form, full price)                         |
| Applies to                  | Physical and digital listings, same plans and prices                                                                                                        |
| Starting the acceleration   | Admin badge only, no email. The admin runs ads and 置頂 by hand. 30 days count from `approvedTime`                                                          |
| Refunds                     | Manual in the ECPay backend, as today (including a bundle listing that is rejected)                                                                         |
| Card stats                  | 上架 N 天 only (from `approvedTime`). No GA4 views or contact counts in this work                                                                           |
| 待繳費 block                | Removed. `awaiting_payment` shows as 待付款 with the pay button; ECPay's own page and email give the ATM/超商 code                                          |
| Pay button wording          | 「透過綠界 立即付款」 plus the line 「🔒 由綠界科技 ECPay 處理付款，Bezold 不會看到你的卡號或帳戶資料」                                                     |
| Stats labels                | Physical: 累計刊登店面 / 買家俱樂部會員 / 店主回報已頂讓. Digital: 累計刊登案件 / 買家俱樂部會員 / 賣家回報已頂讓. 「累計」 because the counts include sold |
| 「成交不另抽成」            | True; shown on the /sell step                                                                                                                               |
| Claims removed from mockups | 首頁編輯精選, 精選標籤, 主動推播給買家, 48 小時內升級送優化, 30 天沒詢問全額退費, 3,700 月活躍用戶: no feature or policy behind them                        |

### Assumptions (review these)

1. **Switching plans never edits an order's amount.** If an open checkout exists for the other plan, it is marked `superseded` and a new payment is created. A superseded order that still gets paid (an ATM code paid late, a card page left open) is honoured if the listing is unpaid, and recorded as `duplicate_paid` for a manual refund if it is already paid.
2. **Completeness is equal-weighted** over the checklist items below; the list lives in one constant so it can be tuned.
3. **Matched buyers** are counted in code over `hasBuyerProfile == true` users (one single-field query). Fine at today's member count; revisit past ~5,000 members.
4. **The matched-buyer block** is hidden at 0 matches. At 1–2 it shows the count only; from 3 it also lists 3 anonymised rows (city and budget labels only, never a name or contact). Decided 2026-12-08.
5. **The 等待成本 line** (physical only) shows `monthlyRent ÷ 30` per day and hides when rent is empty or 0.
6. **One SPEC.md** with a section per module (memory note: overwrite per feature, no `SPEC-xxx.md` copies).

### Out of scope

- GA4 per-listing views and contact counts for sellers.
- Automatic 置頂 or ad start; buying 加速包 through ECPay for already-paid live listings; 基礎 / 急售 plans through ECPay.
- Refund automation, invoices, the reminder email's content (it keeps offering NT$500).
- Changing the price, the 2026-12-01 cutoff, or the admin approval gate.

## Tech Stack

Next.js 14 App Router, TypeScript, Firebase Admin SDK (route handlers) and client SDK (seller pages), ECPay AIO (`lib/ecpay/*`), CSS Modules + Tailwind, `qrcode`. No new dependencies.

## Design

### Module `bundle-checkout`

**Constants** (`constant/payment.ts`):

```ts
export const LISTING_PLAN = { LISTING: "listing", BUNDLE: "bundle" } as const;
export const ACCELERATION_BUNDLE_PRICE = 3000; // 熱門加速包 3,200 − 現折 200
export const ACCELERATION_BUNDLE_DISCOUNT = 200;
export const ACCELERATION_BUNDLE_DAYS = 30;
export const planAmount = (plan: ListingPlan) =>
  plan === LISTING_PLAN.BUNDLE
    ? LISTING_FEE_AMOUNT + ACCELERATION_BUNDLE_PRICE
    : LISTING_FEE_AMOUNT;
```

`PAYMENT_STATUS` gains `SUPERSEDED: "superseded"`. The 熱門加速包 list price (3,200) is read from `ACCELERATION_PLANS` (`id: "hot"`), not repeated.

**Data:**

- `PaymentDoc.plan?: ListingPlan` — absent = `listing` (every payment before this work).
- `ListingFee.plan?: ListingPlan` — copied from the paid payment.
- `Store.acceleration?: { plan: "hot"; source: "bundle"; paymentId: string; paidAt: Timestamp }` — Admin SDK only. Start and end dates are derived: start = the later of `approvedTime` and `paidAt`, end = start + 30 days. Not in `sellFormKeys()` or `ownerEditableKeys()`; rules tests prove an owner cannot write it.

**Flow changes:**

1. `POST /api/payments/listing-fee` accepts `{ storeId, plan? }` (default `listing`; anything else → 400 `invalid_field`). `getOrCreateListingFeePayment(store, uid, plan)`: in its transaction, reuse an open payment with the same plan; otherwise mark open payments `superseded` and create one with `amount: planAmount(plan)`. The amount still comes only from the server.
2. `/pay/[paymentId]`: refuses `superseded` payments (「這筆付款已改用其他方案，請回到我的刊登重新付款」). ECPay order for a bundle:
   - `TotalAmount` 3500.
   - `ItemName` `Bezold 刊登費－{storeName} 500 元 x1#熱門加速包 3000 元 x1` (ECPay splits items on `#`). The whole string still goes through `sanitizeItemText`, which must keep `#` and must not cut the second item; cap the store-name part, not the whole string.
   - `TradeDesc` `Bezold 刊登費＋熱門加速包`.
   - The page's own summary line shows the plan and amount.
3. `applyEcpayResult`, paid branch:
   - Already settled by **another** payment (`store.listingFee.status` paid or waived and `paymentId` differs) → the `MerchantTradeNo` goes into the payment's existing `duplicatePaid` list; the store is untouched; outcome `duplicate_paid`; no paid email and no GA4 purchase. This also closes the gap today where a second paid payment would overwrite `listingFee`.
   - Otherwise as today, plus `listingFee.plan`, and for a bundle `acceleration = { plan: "hot", source: "bundle", paymentId, paidAt }` in the same transaction.
   - `superseded` payments are not rejected: the money is real.
4. Payment-success email: a bundle says 「刊登費＋熱門加速包 NT$3,500」 and that the 30 days start when the listing goes live. `scripts/preview-payment-emails.mjs` renders the bundle variant too.
5. Admin (`app/admin/store/list/page.tsx`, `StoreDetailDrawer.tsx`): a 加速包 badge — 「加速包・待上架」 before `approvedTime`, 「加速包・剩 N 天」 during, 「加速包・已結束」 after. The 付款 column shows NT$3,500 for bundles. The 重新查詢付款 sync path gets the same bundle handling because it calls `applyEcpayResult`.
6. Rejecting a listing that has `acceleration` (list page and drawer) shows a warning in the reject confirmation: 「這筆刊登已付熱門加速包 NT$3,000。若賣家不再送審，請到綠界後台退款。」 It does not block the reject.
7. GA4 (added on main by the purchase-event work): `begin_checkout` in `AutoSubmitForm.tsx` and the server `purchase` in `lib/analytics/measurementProtocol.ts` send the plan's items — `listing_fee` 500, plus `acceleration_hot` 3,000 for a bundle — from one `planAnalyticsItems(plan)` in `constant/payment.ts`, with `value` = the payment amount.
8. Client API: `PayListingFeeButton` takes `plan` and sends it; `PayQrDialog` title shows the plan and amount (付款上架 NT$500 / 刊登＋加速包 NT$3,500).

### Module `seller-stats`

`GET /api/stores/[storeId]/listing-insights` — `verifyUserToken`, the caller must own the store (403 otherwise). Returns:

```ts
interface ListingInsights {
  site: { listings: number; buyerClubMembers: number; sold: number } | null;
  matchedBuyers: {
    count: number;
    samples: { cityLabel: string; budgetLabel: string }[]; // exactly 3 when count ≥ 3, else []; no identity
  };
}
```

- `site.listings`: physical listing → `physicalListings`; digital listing → `physicalListings + digitalAssets` (from `getSiteStats`). `sold` from `getSiteStats`. `buyerClubMembers`: `count()` of users with `hasBuyerProfile == true`. `site` is `null` if Firestore fails; the screen then hides the stats band.
- **Matching** (pure function in `utils/buyerMatch.ts`, unit-tested):
  - Category: buyer `category` equals the store `category`; a digital listing matches `DIGITAL_ASSET`.
  - City: physical listings need the same `city`; digital ignores city (buyers may pick 不限地區).
  - Budget: the store's price (lower bound, in 萬) falls inside the buyer's `amountItems` range; `面議` (price 0 with `priceNegotiable`) matches every budget.
- Cached per store for 10 minutes (`unstable_cache`, keyed by storeId) so reloading the pay step does not re-scan users.
- `amountItems` moves from `components/SearchFilter/DropDowns.tsx` to `constant/` so the server can import it without a client component (keep the old export as a re-export).

### Module `sell-pay-step`

Replaces the two post-submit branches of `SellForm.tsx` (`createdStoreId` set) with `app/(new)/sell/_components/PayStep/index.tsx` and its `PayStep.module.css`. `ListingFeeCallout` stays only on the form itself (before submit).

Sections, top to bottom (as in the prototypes):

1. Header: kicker 「— 店面資料已送出 · 最後一步 —」, title, three promises (physical: 付款後 24 小時內審核上架 / 一次付清，刊登到頂讓為止 / 之後修改內容不另收費; digital leads with 匿名刊登，不公開你的身分).
2. Two columns: matched buyers (hidden at 0; count only at 1–2; count plus 3 rows from 3) and a preview of the listing card (photo once uploaded; digital shows type tags, years, revenue and price range, never a photo). The bundle plan adds a 置頂 ribbon to the preview.
3. Stats band with the labels in Decisions, 「刊登費一次付清，成交不另抽成。」 (digital adds 「；解鎖費由買家付。」), and 「統計至 {today} · 頂讓案例為賣家自行回報」.
4. Main box:
   - **Physical:** 選擇上架方式 → 等待成本 line → two plan cards → photo upload row (選填, existing `StoreImageUpload`) → checkout row.
   - **Digital:** ① 上傳營收與數據截圖 (existing `VerificationImageUpload`, 必填) → three privacy boxes → ② 選擇上架方式 → optional photos (「不會公開」) → checkout row. Until one screenshot exists, the pay button and 「稍後再付款」 are disabled with 「↑ 先上傳至少 1 張營收與數據截圖」.
5. Checkout row: 「稍後再付款，先到我的刊登 →」 (link to /my-listings) and 「透過綠界 立即付款 NT$500 / NT$3,500 →」 (`PayListingFeeButton` with the chosen plan) plus the trust line.

Plan cards: 刊登到頂讓為止 NT$500; 刊登＋熱門加速包 NT$3,500 with ~~NT$3,700~~, badge 最快找到買家, and 「🎁 上架時一起加購，現折 NT$200」. Bundle bullet text comes from `ACCELERATION_PLANS.hot`. Default selection: `listing`.

Listings created before `LISTING_FEE_START` never reach this screen in practice; if one does (dev override), it shows the old success screen.

### Module `listing-card`

Rebuilds `ListingCard.tsx` (and its CSS module) into a head + up to two panels + footer, matching `my-listings-card-prototype.html`. `ListingFeeStatus.tsx` is deleted; its states fold into the card.

**State → card:**

| Listing                                            | Badge                                        | Head                          | Right panel                                                                                |
| -------------------------------------------------- | -------------------------------------------- | ----------------------------- | ------------------------------------------------------------------------------------------ |
| pending/rejected, fee unpaid or `awaiting_payment` | 待付款                                       | steps 送出→**付款**→審核→上架 | 「完成付款，就能上架」 + two plans + pay button + trust line                               |
| pending, fee paid/waived/exempt                    | 審核中                                       | steps at 審核                 | 已收到付款 (or 免付款)                                                                     |
| rejected, fee settled                              | today's rejected badge and reason, unchanged | —                             | —                                                                                          |
| approved                                           | 刊登中                                       | 上架 N 天                     | 加速包 box (Google Form, today's copy) — or, with `acceleration`, 「熱門加速包 · 剩 N 天」 |
| sold                                               | unchanged                                    | unchanged                     | none                                                                                       |

On mobile an unpaid card puts the pay panel first; otherwise the checklist comes first.

**Completeness checklist** (left panel, shown whenever any item is incomplete, in every non-sold state). Items live in `constant/listingCompleteness.ts`; the scoring is a pure function in `utils/listingCompleteness.ts`, unit-tested.

| Physical                               | Digital            |
| -------------------------------------- | ------------------ |
| 店面照片 ≥ 3 (shows `n/5`)             | 營收與數據截圖 ≥ 1 |
| 頂讓金 is not 面議                     | 頂讓金 is not 面議 |
| 描述 ≥ 50 字 (shows the current count) | 描述 ≥ 50 字       |
| 坪數                                   | 經營年數           |
| 月租金                                 | 平均月營收         |

- 刊登完整度 = done ÷ total, shown as a percentage with a meter.
- Each missing item links to `/my-listings/edit/{id}#{fieldId}`; `EditListingForm` gets matching `id`s on those fields and scrolls to the hash.
- One line lists what is done (「✓ 已完成：…」).
- The note under the list depends on state. Unpaid: 「資料越完整，買家越敢主動聯絡。修改刊登不另收費。」 In review: 「現在補上，會和這次審核一起看，不用多等。」 Live: 「…送出後約 24 小時內重新審核上架。」 Editing a live listing sends it back to review, so the live note says so.
- The old `needsScreenshots` warning becomes the digital screenshot item.

**Footer:**

- Before live: 編輯刊登 and 「N 天前送出」.
- Live: 編輯 · 分享到 LINE · 複製連結 · 查看刊登, plus the existing mark-sold action, restyled as 「已經頂出去了？告訴我們」.

`AccelerationBanner` stays at the page level as it is.

### Files

| Module            | Files                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `bundle-checkout` | `constant/payment.ts`, `types/Payment.ts`, `types/Store.ts`, `firebase/serverUtils/payment.ts`, `app/api/payments/listing-fee/route.ts`, `app/(new)/pay/[paymentId]/page.tsx`, `lib/ecpay/aio.ts`, `lib/payment/emailTemplates.ts`, `lib/payment/paidEmail.ts`, `app/(new)/_components/PayListingFeeButton.tsx`, `PayQrDialog.tsx`, `app/admin/store/list/page.tsx`, `StoreDetailDrawer.tsx`, `scripts/preview-payment-emails.mjs`, `tests/rules/stores.test.ts`, `tests/unit/*` |
| `seller-stats`    | `app/api/stores/[storeId]/listing-insights/route.ts`, `firebase/serverUtils/store.ts` (buyer-club count, buyer scan), `utils/buyerMatch.ts`, `constant/amount.ts` (moved `amountItems`), `components/SearchFilter/DropDowns.tsx`, `tests/unit/buyerMatch.test.ts`                                                                                                                                                                                                                |
| `sell-pay-step`   | `app/(new)/sell/_components/PayStep/*`, `SellForm.tsx`, `hooks/useListingInsights.ts`                                                                                                                                                                                                                                                                                                                                                                                            |
| `listing-card`    | `app/(new)/my-listings/_components/ListingCard.tsx` (+ sub-components at the bottom or in `ListingCard/`), its CSS module, `ListingFeeStatus.*` (deleted), `constant/listingCompleteness.ts`, `utils/listingCompleteness.ts`, `app/(new)/my-listings/edit/[storeId]/_components/EditListingForm.tsx`, `tests/unit/listingCompleteness.test.ts`                                                                                                                                   |

Before building any UI, check `components/refactored/` for primitives (Button, Pill, Card). A generic plan-choice card or step tracker used by both /sell and /my-listings goes to `components/refactored/`.

## Commands

```bash
nvm use
npm run dev
npm run build
npx eslint --no-eslintrc -c .eslintrc.json app components lib firebase constant types utils hooks
npm run test:unit
npm run test:rules
npx prettier --write <changed files>
ngrok http 3000 --url=<your-ngrok-static-domain>   # ECPay callbacks in dev
node scripts/preview-payment-emails.mjs
```

Dev testing of the fee UI before a listing's date: `NEXT_PUBLIC_LISTING_FEE_START_OVERRIDE=YYYY-MM-DD` in `.env.development` (dev only).

## Code Style

Follows CLAUDE.md: CSS Modules for paint and Tailwind for layout, never both on one element; `cn()`; tokens from `app/(new)/layout.module.css`; readable names; `COLLECTIONS.*`; no `undefined` in Firestore writes; prettier. Pure logic goes in `utils/` with relative imports so `node --test` can load it:

```ts
// utils/listingCompleteness.ts
export const listingCompleteness = (store: CompletenessInput) => {
  const items = completenessItemsFor(store.listingType).map((item) => ({
    ...item,
    done: item.isDone(store),
  }));
  const doneCount = items.filter((item) => item.done).length;
  return { items, percent: Math.round((doneCount / items.length) * 100) };
};
```

## Testing Strategy

- **Unit** (`npm run test:unit`): `planAmount`; `buyerMatches` (category, city ignored for digital, budget edges, 面議 matches all) and the samples rule (none below 3 matches, exactly 3 from 3); `listingCompleteness` (physical and digital, empty and full stores, percent rounding); `sanitizeItemText` keeps both bundle items and `#`.
- **Rules** (`npm run test:rules`): an owner cannot create or update a store with `acceleration`; existing owner edits still pass.
- **Stage end-to-end** (dev server + ngrok, merchant `3002607`):
  - /sell physical, bundle → desktop QR dialog says NT$3,500 → ECPay page shows two items totalling 3,500 → card `4311-9522-2222-2222` → listing 審核中, `listingFee.plan = "bundle"`, `acceleration` set, email says 刊登費＋熱門加速包.
  - Start `listing`, then switch to `bundle` before paying → the first payment is `superseded`, /pay for it shows the 已改用其他方案 message.
  - ATM for `listing`, then pay `bundle` by card, then 模擬付款 the ATM → the second paid result is recorded `duplicate_paid`, the listing keeps the bundle.
  - Re-post a bundle notification → one paid transition, `1|OK`.
  - Admin approves the bundle listing → badge 加速包・剩 30 天.
  - Digital /sell → pay and 稍後再付款 disabled until a screenshot uploads.
- **Visual:** /sell (physical and digital, both plans) and /my-listings (each state in the table, complete and incomplete) at desktop and 375 px, compared with the prototypes; before/after screenshots in the PR per CLAUDE.md.

## Boundaries

- **Always:** take every amount from server constants; keep `acceleration` and `listingFee` Admin-SDK-only; make every payment transition idempotent inside a transaction; never send buyer identity or contact in `listing-insights`; hide any number that failed to load instead of showing 0; run prettier, lint, unit and rules tests.
- **Ask first:** changing prices, the discount or the plan copy; offering the bundle to already-paid listings; adding GA4 seller stats; adding a dependency; any change in the ECPay merchant backend.
- **Never:** edit the amount of an existing payment; mark a listing paid or accelerated from the client; show a claim the product cannot back (removed list above); expose `verificationImages` or digital photos in the preview card; commit ECPay keys.

## Success Criteria

1. A seller finishing /sell sees matched buyers (or no block at 0), the stats band, and both plans, and can pay NT$500 or NT$3,500 through ECPay on desktop (QR) and mobile.
2. A digital seller cannot pay or leave the step until one screenshot is uploaded.
3. After a bundle payment, the listing has `listingFee.plan = "bundle"` and `acceleration`; the admin list shows the badge, counting 30 days from approval.
4. Switching plans never changes an existing order's amount; a late payment on a superseded order is either honoured (unpaid listing) or recorded as `duplicate_paid` (paid listing), never overwriting `listingFee`.
5. Each /my-listings state renders as in the table; the checklist appears exactly when an item is missing and links to the right field; the 待繳費 block is gone.
6. `npm run build`, lint, `npm run test:unit` and `npm run test:rules` pass; the stage end-to-end checks pass.

## Resolved Questions (2026-12-08)

1. **Completeness thresholds:** 店面照片 ≥ 3, 描述 ≥ 50 字.
2. **Matched buyers:** hidden at 0; count only at 1–2 (one or two rows would look thin); count plus 3 anonymised rows from 3 up. The endpoint sends no samples below 3.
3. **Rejected bundle listing:** the reject confirmation warns the admin to refund the 加速包 in the ECPay backend; refunds stay manual.
