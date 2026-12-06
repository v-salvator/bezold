# Spec: 刊登費 conversions in GA4 and Google Ads

Status: draft, waiting for approval. Decisions below come from the Q&A in the session that wrote this spec (2026-12-01).

## Objective

GA4 should know when a seller **actually paid** the NT$500 刊登費, not only that they clicked the pay button, so the owner can see payment revenue in GA4 and Google Ads can optimise for sellers who pay.

Today GA4 records `listing_fee_pay_click` and `listing_fee_qr_open`, both before the seller reaches ECPay. A payment is confirmed only by ECPay's server-to-server notification (`/api/payments/ecpay/notify`) or the admin 重新查詢付款, and no browser is there to call `trackEvent`. ATM and 超商 payments settle hours or days later. The site has no Google Ads tag.

### User stories

- **Owner, GA4:** the Monetization reports show one `purchase` of NT$500 (TWD) per paid listing, with `transaction_id` = the payment id, attributed to the visit that led to it where possible.
- **Owner, GA4 funnel:** `begin_checkout` shows how many sellers reach ECPay's page, so `listing_fee_pay_click` → `begin_checkout` → `purchase` is a funnel.
- **Owner, Google Ads:** after linking GA4 to Google Ads and importing `purchase` as a conversion (console work, no code), paid listings that came from an ad count as Ads conversions.

### Decisions

| Topic        | Decision                                                                                                                                                                                                             |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Ads route    | Import from GA4. Code sends GA4 events only; no Google Ads (AW-) tag on the site.                                                                                                                                    |
| Paid event   | GA4 `purchase`, sent from the server through the GA4 **Measurement Protocol** when a payment becomes paid (ECPay notify or admin sync).                                                                              |
| Funnel event | GA4 `begin_checkout`, sent from the browser on `/pay` just before the form posts to ECPay.                                                                                                                           |
| Not tracked  | `add_payment_info` (ATM / 超商 code issued), refunds, 免付款 (waived).                                                                                                                                               |
| Attribution  | The browser on `/pay` reports its GA `client_id` and `session_id` for that checkout attempt; the server sends `purchase` with them. That is what lets GA4 and Ads tie the payment to the seller's visit or ad click. |
| No client id | If `/pay` never reported one (ad blocker, analytics off, beacon lost), `purchase` is still sent with a generated `client_id`: the revenue counts, the attribution is lost.                                           |
| Dev          | Dev and prod share one measurement ID. In dev the server posts to GA4's **validation** endpoint (`/debug/mp/collect`), which records nothing, and logs what GA4 says. Only prod posts to `/mp/collect`.              |
| Kill switch  | No `GA4_MP_API_SECRET` → nothing is sent, silently.                                                                                                                                                                  |
| Exactly once | A `purchaseEventSentAt` claim on the payment (same pattern as `paidEmailSentAt`), so ECPay's retries and an admin re-check never send twice. GA4 also de-duplicates `purchase` by `transaction_id`.                  |

### Flow

1. Seller opens `/pay/{paymentId}` (on the same computer, or on a phone after the QR scan). The page creates a new `MerchantTradeNo` as today.
2. `AutoSubmitForm`, before it submits:
   1. waits for analytics, at most **1.5 s**: `getAnalyticsClient()`, then `gtag("get", <measurement id>, "client_id" | "session_id")`;
   2. sends `trackEvent("begin_checkout", { currency: "TWD", value: 500, items: [LISTING_FEE_ITEM] })`;
   3. sends `navigator.sendBeacon("/api/payments/{paymentId}/checkout-client", { merchantTradeNo, clientId, sessionId })` when it has a client id;
   4. submits the form. A timeout or any error skips straight to submit: tracking never blocks or breaks checkout.
3. `POST /api/payments/[paymentId]/checkout-client` (no sign-in: a phone after a QR scan may not be signed in; the payment id is the unguessable link the seller already holds):
   - `merchantTradeNo` must be in the payment's `merchantTradeNos`, `clientId` must match `^\d+\.\d+$`, `sessionId` (optional) `^\d+$`; otherwise 400, nothing written.
   - Writes `checkoutClients.{merchantTradeNo} = { clientId, sessionId? }` on the payment with the Admin SDK. Answers 204.
4. ECPay notify (or admin 重新查詢付款) returns outcome `paid`. Next to `sendListingFeePaidEmail`, the server calls `sendListingFeePurchaseEvent(paymentId)`:
   1. claims `purchaseEventSentAt` in a transaction; if already claimed, stops;
   2. picks the ids for `paidMerchantTradeNo`, else the most recent entry in `checkoutClients`, else a generated `client_id`;
   3. posts the Measurement Protocol payload (below) with a **3 s** timeout;
   4. on a network error or non-2xx, releases the claim and logs `[ga4] purchase not sent: …`. It never throws: ECPay must still get `1|OK` within its 10-second limit.

### Measurement Protocol payload

`POST https://www.google-analytics.com/mp/collect?measurement_id={NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID}&api_secret={GA4_MP_API_SECRET}`

```json
{
  "client_id": "1234567890.1733011200",
  "events": [
    {
      "name": "purchase",
      "params": {
        "transaction_id": "<paymentId>",
        "value": 500,
        "currency": "TWD",
        "payment_type": "Credit_CreditCard",
        "session_id": "1733011200",
        "engagement_time_msec": 1,
        "items": [
          {
            "item_id": "listing_fee",
            "item_name": "刊登費",
            "price": 500,
            "quantity": 1
          }
        ]
      }
    }
  ]
}
```

`session_id` is left out when unknown. Nothing personal is sent: no email, uid, phone, store name or seller contact.

## Tech stack

Next.js 14 App Router, TypeScript, Firebase Analytics (gtag) in the browser, Firebase Admin SDK on the server, GA4 Measurement Protocol over `fetch`. No new dependencies.

## Commands

```bash
npm run dev          # dev server, port 3000
npm run build
npx eslint --no-eslintrc -c .eslintrc.json <files>   # lint inside the worktree
npm run test:unit    # node --test tests/unit
npm run test:rules   # only if rules change (they shouldn't)
npx prettier --write <changed files>
```

Stage payment through the ngrok tunnel: `ngrok http 3000 --url=<domain>` with `ECPAY_CALLBACK_BASE_URL` set to it.

## Project structure

| Path                                                                   | Change                                                                                                                                                                            |
| ---------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `lib/analytics/measurementProtocol.ts`                                 | New. Pure helpers: `buildPurchasePayload()`, `pickCheckoutClient()`, `generateClientId()`, id validators. No SDK imports, so unit tests can load it.                              |
| `lib/payment/purchaseEvent.ts`                                         | New. `sendListingFeePurchaseEvent(paymentId)`: claim, pick ids, post, release on failure. Picks the endpoint by `isDevEnvironment()`.                                             |
| `firebase/serverUtils/payment.ts`                                      | `recordCheckoutClient()`, `claimPurchaseEvent()`, `releasePurchaseEventClaim()`.                                                                                                  |
| `types/Payment.ts`                                                     | `PaymentDoc.checkoutClients?: Record<string, { clientId: string; sessionId?: string }>`, `purchaseEventSentAt?: Timestamp` (both stripped from `Payment` like `paidEmailSentAt`). |
| `app/api/payments/[paymentId]/checkout-client/route.ts`                | New `POST` route (step 3).                                                                                                                                                        |
| `app/(new)/pay/[paymentId]/AutoSubmitForm.tsx`                         | Step 2. Gets `paymentId` and `merchantTradeNo` as new props from `page.tsx`.                                                                                                      |
| `app/(new)/pay/[paymentId]/page.tsx`                                   | Pass the two new props.                                                                                                                                                           |
| `lib/payment/ecpayCallback.ts`, `app/api/admin/payments/sync/route.ts` | Call `sendListingFeePurchaseEvent` on `paid`.                                                                                                                                     |
| `constant/payment.ts`                                                  | `LISTING_FEE_ANALYTICS_ITEM` (shared by `begin_checkout` and `purchase`).                                                                                                         |
| `docs/analytics-events.md`                                             | Rows for `begin_checkout` and `purchase`; console steps (below).                                                                                                                  |
| `CLAUDE.md`                                                            | One line on `GA4_MP_API_SECRET`.                                                                                                                                                  |
| `tests/unit/measurementProtocol.test.ts`                               | New.                                                                                                                                                                              |

`firestore.rules` needs no change: `payments` is already closed to the browser SDK and every write here goes through the Admin SDK.

## Code style

Follow the payment code from PR #129: readable names, `// *` comments, server-only env vars never `NEXT_PUBLIC_`, and best-effort side effects that log instead of throw:

```ts
// * best effort: ECPay needs its 1|OK within 10 s, so a slow or failing
// * GA4 call is logged and dropped, never thrown
export const sendListingFeePurchaseEvent = async (paymentId: string) => {
  const apiSecret = process.env.GA4_MP_API_SECRET;
  if (!apiSecret) return;
  if (!(await claimPurchaseEvent(paymentId))) return;
  ...
};
```

## Testing strategy

- **Unit (`tests/unit/measurementProtocol.test.ts`):**
  - `buildPurchasePayload()` matches the payload above, and leaves out `session_id` when it's missing.
  - `pickCheckoutClient()` prefers the paid trade number, then the most recent entry, then `null`.
  - The validators reject `GA1.1.123.456`, `abc`, `""` and accept `123.456`.
  - `generateClientId()` returns the `\d+\.\d+` shape.
- **Dev, end to end (stage + ngrok):** pay a dev listing by card. The dev log shows the `/debug/mp/collect` answer with no `validationMessages`, and the payment doc has `checkoutClients` and `purchaseEventSentAt`. Replaying the notification sends nothing. In GA4 DebugView, `begin_checkout` appears for the `/pay` visit.
- **Checkout never blocked:** with an ad blocker, or analytics blocked in DevTools, `/pay` still reaches ECPay in about 1.5 s or less.
- **Prod, after deploy (owner):** the real NT$500 test payment appears in GA4 Realtime as `purchase`, then in Monetization after a day.

## Boundaries

- **Always:** keep checkout working when analytics fails; keep the notify handler's `1|OK`; send no personal data to Google; run prettier, unit tests, lint and build before each commit.
- **Ask first:** sending any other event server-side; adding a Google Ads tag; changing what `/pay` shows.
- **Never:** send Measurement Protocol hits to `/mp/collect` from dev; put `GA4_MP_API_SECRET` in a `NEXT_PUBLIC_` variable or in the repo; create the API secret, link accounts or change GA4 / Google Ads settings (the owner does all console work).

## Owner setup (console, not code)

1. **GA4 → Admin → Data streams → (web stream) → Measurement Protocol API secrets → Create.** Put the value in Vercel Production as `GA4_MP_API_SECRET`, and in `.env.development` to test the validation endpoint locally. Redeploy.
2. **GA4 → Admin → Events:** mark `purchase` as a key event (重要活動).
3. **GA4 → Admin → Product links → Google Ads links:** link the Google Ads account.
4. **Google Ads → Goals → Conversions → New → Import → Google Analytics 4 → `purchase`.** Make sure Ads auto-tagging is on.

## Success criteria

- [ ] A paid stage payment produces exactly one `purchase` (validated by `/debug/mp/collect` in dev), with `transaction_id` = payment id, `value` 500, `currency` TWD.
- [ ] Replayed notifications and admin 重新查詢付款 on a paid payment send nothing more.
- [ ] `begin_checkout` fires on `/pay` before the hand-off to ECPay; checkout still works with analytics blocked.
- [ ] With `GA4_MP_API_SECRET` unset, nothing is sent and payments behave as today.
- [ ] Unit tests, lint and build pass.
- [ ] After the owner's setup, the real prod payment shows in GA4 as revenue.

## Open questions

- None blocking. Ads attribution of Measurement Protocol events depends on GA4 matching `client_id` + `session_id` to a session with an ad click. Expect it to work for card payments, and to be weaker for ATM / 超商 payments that settle after the session has ended.
- The owner's real NT$500 test payment and its refund will show in GA4 as one purchase (refunds aren't tracked). Its effect is small; say if it should be excluded.
