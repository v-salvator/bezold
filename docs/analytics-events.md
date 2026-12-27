# Analytics Events

## Overview

The site uses **Firebase Analytics (GA4)**. Initialization is browser-only and
lazy — see [`firebase/client.ts`](../firebase/client.ts) (`getAnalyticsClient`,
`trackEvent`). Page views are sent automatically by
[`components/AnalyticsTracker.tsx`](../components/AnalyticsTracker.tsx), mounted
once in the root layout. All custom events go through the `trackEvent()` helper,
which safely no-ops on the server and on unsupported browsers.

`AnalyticsTracker` is the **only** source of `page_view`. Analytics is initialized
with `send_page_view: false` so gtag doesn't also send one on load. In the GA4
console, keep Enhanced measurement → Page views → "Page changes based on browser
history events" **off**, or every client-side navigation is counted twice.

**`/listing-check` is never tracked.** Its URL carries the one-time `?t=`
token from the listing follow-up email, and gtag attaches the full page URL to
every hit. So `getAnalyticsClient()` returns `null` on that path: no page view,
no custom events, and gtag never loads there. Seller answers are recorded in
Firestore (`*FollowUp`) and shown in admin instead.

**Never name an event parameter `source`, `medium`, `campaign`, `term` or
`content`.** GA4 reads those as traffic-source fields, so an event carrying
them rewrites the session's source / medium — until 2026-11 the buyer club
events sent `source: "fab"` etc. and GA4 reported `fab`, `contact_gate_blur`
and `auto` as session sources. The entry point is sent as `entry_point`
instead (register it as an event-scoped custom dimension in GA4 Admin).

### User ID

[`components/AnalyticsUserId.tsx`](../components/AnalyticsUserId.tsx), mounted
once in the root layout, sets GA4 `user_id` to the **Firebase uid** on sign-in
and clears it on sign-out (skipped on `/admin`). The server-side `purchase`
sends the payer's uid as `user_id` too (see Server-side events). `AnalyticsTracker` waits for auth to restore (`auth.authStateReady()`) and sets
`user_id` before each `page_view`, so a full page load's first hit carries it. Only the uid
is ever sent: never email, phone or name.

Why: sellers often sign up in one browser (LINE / Facebook in-app) and open the
verification email, then pay, in another (Safari / Chrome). Without `user_id`
GA4 counts two users, and the paying one has no source (issue #136).

Known limits:

- Joining needs the seller to be signed in on both browsers at some point.
- User-scoped reports (first user source) join up; the session source of the
  purchase session can still read `(direct)`.

---

## Event reference

| Event                          | When it fires                                                                                                                                                                                                          | Parameters                                                                                                                                                                          | Fired from                                                                                         |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `page_view`                    | Every client-side route change (App Router). Excludes `/admin/*`.                                                                                                                                                      | `page_path`, `page_location`, `page_title`                                                                                                                                          | [`AnalyticsTracker.tsx`](../components/AnalyticsTracker.tsx)                                       |
| `sell_cta_click`               | User clicks any "免費刊登" CTA                                                                                                                                                                                         | `cta_location`                                                                                                                                                                      | See CTA table below                                                                                |
| `store_listing_submit`         | A store listing is **successfully created** (after the Firestore write)                                                                                                                                                | `store_id`, `category`, `city`, `listing_type`, `acquisition_source` (answer to 「您從哪裡知道 Bezold？」, see [`constant/acquisitionSource.ts`](../constant/acquisitionSource.ts)) | [`SellForm.tsx`](<../app/(new)/sell/_components/SellForm.tsx>)                                     |
| `store_listing_edit`           | A store listing is **successfully updated** (after the Firestore write)                                                                                                                                                | `store_id`, `category`, `city`, `listing_type`                                                                                                                                      | [`EditListingForm.tsx`](<../app/(new)/my-listings/edit/[storeId]/_components/EditListingForm.tsx>) |
| `sign_up`                      | An account is **successfully created** (auth + user doc)                                                                                                                                                               | `method` (`"email"`), `entry_point`                                                                                                                                                 | [`signup.ts`](../lib/auth/signup.ts) (every signup surface)                                        |
| `verification_email_sent`      | A verification email is sent (signup or resend)                                                                                                                                                                        | `trigger`, `entry_point`, `delivery`                                                                                                                                                | [`verification.ts`](../lib/auth/verification.ts)                                                   |
| `email_verified`               | The first time this page session sees the account flip to verified                                                                                                                                                     | `detected_by` (`page_load` / `manual_check`)                                                                                                                                        | [`useEmailVerification.ts`](../hooks/useEmailVerification.ts)                                      |
| `newsletter_view`              | The homepage newsletter block scrolls into view                                                                                                                                                                        | `location` (`"home_after_hero"`)                                                                                                                                                    | [`Newsletter.tsx`](<../app/(new)/_components/Newsletter.tsx>)                                      |
| `acceleration_cta_click`       | User clicks any 頂讓加速包 (acceleration package) CTA                                                                                                                                                                  | `plan`                                                                                                                                                                              | See CTA table below                                                                                |
| `editor_pick_guide_click`      | User clicks a link to the 編輯精選 rules page (`/policy/editor-pick`)                                                                                                                                                  | `location`                                                                                                                                                                          | See location table below                                                                           |
| `editor_pick_extend_click`     | On the 編輯精選 page, user clicks "了解延長精選" (→ LINE)                                                                                                                                                              | —                                                                                                                                                                                   | [`EpExposure.tsx`](<../app/(new)/policy/editor-pick/_components/EpExposure.tsx>)                   |
| `editor_pick_cta_click`        | On the 編輯精選 page, user clicks the final CTA "前往我的刊登"                                                                                                                                                         | `cta_location` (`"final"`)                                                                                                                                                          | [`EpFinalCta.tsx`](<../app/(new)/policy/editor-pick/_components/EpFinalCta.tsx>)                   |
| `buyer_club_popup_impression`  | The buyer club popup opens, however it was opened                                                                                                                                                                      | `entry_point`                                                                                                                                                                       | [`BuyerClubPopup.tsx`](<../app/(new)/store/[storeId]/_components/BuyerClubPopup.tsx>)              |
| `buyer_club_popup_dismiss`     | The popup is closed without signing up                                                                                                                                                                                 | `entry_point`                                                                                                                                                                       | [`BuyerClubPopup.tsx`](<../app/(new)/store/[storeId]/_components/BuyerClubPopup.tsx>)              |
| `quiz_start`                   | 開始測驗 (intro) or 我也要測 (someone else's shared result) on `/quiz`                                                                                                                                                 | `entry_point` (`intro` / `shared_result`), `shared_type` (only from a shared result)                                                                                                | [`QuizApp`](<../app/(new)/quiz/_components/QuizApp/index.tsx>)                                     |
| `quiz_answer`                  | An option is chosen on `/quiz` (each question; again after 上一題)                                                                                                                                                     | `question_number` (1–10)                                                                                                                                                            | [`QuizApp`](<../app/(new)/quiz/_components/QuizApp/index.tsx>)                                     |
| `quiz_complete`                | Question 10 is answered and the result shows                                                                                                                                                                           | `result_type` (`night` / `slow` / `cash` / `craft` / `scale`)                                                                                                                       | [`QuizApp`](<../app/(new)/quiz/_components/QuizApp/index.tsx>)                                     |
| `quiz_signup`                  | A buyer club account is **successfully created** from the `/quiz` result page                                                                                                                                          | `result_type`                                                                                                                                                                       | [`QuizBuyerClub.tsx`](<../app/(new)/quiz/_components/QuizBuyerClub.tsx>)                           |
| `quiz_share`                   | The result is shared: the native share sheet completed, or the share text was copied (a closed share sheet sends nothing)                                                                                              | `result_type`, `method` (`native` / `copy`)                                                                                                                                         | [`QuizResult.tsx`](<../app/(new)/quiz/_components/QuizResult.tsx>)                                 |
| `contact_gate_view`            | A logged-out visitor sees the locked seller contact block (once per page view)                                                                                                                                         | `store_id`                                                                                                                                                                          | [`SellerContactGate.tsx`](<../app/(new)/store/[storeId]/_components/SellerContactGate.tsx>)        |
| `contact_gate_click`           | One of the three locks on the seller contact block is clicked                                                                                                                                                          | `store_id`, `trigger`                                                                                                                                                               | [`SellerContactGate.tsx`](<../app/(new)/store/[storeId]/_components/SellerContactGate.tsx>)        |
| `seller_contact_phone`         | A **signed-in** member taps 「撥打賣家電話」 (unlocked)                                                                                                                                                                | `store_id`                                                                                                                                                                          | [`SellerContactGate.tsx`](<../app/(new)/store/[storeId]/_components/SellerContactGate.tsx>)        |
| `seller_contact_line`          | A **signed-in** member taps 「加 LINE 聯繫」 (unlocked)                                                                                                                                                                | `store_id`                                                                                                                                                                          | [`SellerContactGate.tsx`](<../app/(new)/store/[storeId]/_components/SellerContactGate.tsx>)        |
| `seller_contact_threads`       | A **signed-in** member taps 「到 Threads 私訊賣家」 (unlocked)                                                                                                                                                         | `store_id`                                                                                                                                                                          | [`SellerContactGate.tsx`](<../app/(new)/store/[storeId]/_components/SellerContactGate.tsx>)        |
| `asset_link_click`             | A **signed-in** member opens a digital asset's link (「查看資產連結」)                                                                                                                                                 | `store_id`                                                                                                                                                                          | [`SellerContactGate.tsx`](<../app/(new)/store/[storeId]/_components/SellerContactGate.tsx>)        |
| `marquee_store_click`          | User clicks a store in the 跑馬燈 under the menu ([`StoreMarquee`](<../app/(new)/_components/StoreMarquee/index.tsx>))                                                                                                 | `store_id`, `page` (`home` \| `store_list` \| `digital_assets`)                                                                                                                     |
| `digital_launch_threads_click` | 「追蹤 Threads，搶先看最新消息」 on a 數位資產 pre-launch teaser (opens Threads in a new tab)                                                                                                                          | `location` (same values as the teaser `cta_location`s below)                                                                                                                        | [`LaunchCtas.tsx`](<../app/(new)/_components/DigitalAssetsLaunch/LaunchCtas.tsx>)                  |
| `sold_feedback_submit`         | A seller's 頂讓回饋 is **successfully saved** from the /my-listings dialog (POST 2xx or already saved)                                                                                                                 | `via` (`my-listings`), `has_comment`                                                                                                                                                | [`SoldFeedbackDialog.tsx`](<../app/(new)/my-listings/_components/SoldFeedbackDialog.tsx>)          |
| `sold_feedback_skip`           | The /my-listings 頂讓回饋 dialog is closed or skipped without submitting                                                                                                                                               | `via` (`my-listings`)                                                                                                                                                               | [`SoldFeedbackDialog.tsx`](<../app/(new)/my-listings/_components/SoldFeedbackDialog.tsx>)          |
| `listing_fee_pay_click`        | The 綠界 pay button is clicked (/my-listings card or the /sell pay step), before the checkout starts                                                                                                                   | `store_id`, `plan` (`listing` NT$500 / `bundle` NT$3,500)                                                                                                                           | [`PayListingFeeButton.tsx`](<../app/(new)/_components/PayListingFeeButton.tsx>)                    |
| `listing_fee_qr_open`          | The desktop QR dialog for paying the 刊登費 opens                                                                                                                                                                      | `store_id`                                                                                                                                                                          | [`PayQrDialog.tsx`](<../app/(new)/_components/PayQrDialog.tsx>)                                    |
| `begin_checkout`               | GA4 ecommerce event: `/pay` is about to post the seller to ECPay's checkout (any device, including a phone after the QR scan)                                                                                          | `currency` (`TWD`), `value` (500 or 3,500), `items` (see [Ecommerce items](#ecommerce-items))                                                                                       | [`AutoSubmitForm.tsx`](<../app/(new)/pay/[paymentId]/AutoSubmitForm.tsx>)                          |
| `purchase`                     | GA4 ecommerce event, **sent from the server** (Measurement Protocol) when ECPay confirms the 刊登費 is paid, or the admin 重新查詢付款 finds it paid. Once per payment. See [Server-side events](#server-side-events). | `transaction_id` (payment id), `value` (500 or 3,500), `currency` (`TWD`), `payment_type` (ECPay's, e.g. `Credit_CreditCard`), `items` (see [Ecommerce items](#ecommerce-items))    | [`purchaseEvent.ts`](../lib/payment/purchaseEvent.ts)                                              |

> Conversion events (`store_listing_submit`, `sign_up`) fire **only on success**,
> so failed or invalid attempts are not counted.

> Since 2026-12-27 digital assets use the same contact gate as stores, so
> `contact_gate_*` and `seller_contact_*` cover both. Retired the same day, still
> in older GA4 data: `digital_inquiry_click`, `digital_inquiry_submit` and the
> `digital_inquiry` entry point (the old 「我有興趣，想申請了解」 button).

### Buyer club `entry_point` / `contact_gate_click` `trigger` values

One popup serves two jobs: the daily invitation to join the buyer club, and the
unlock step for a seller's contact details. `entry_point` is what separates them —
in GA4 it answers "does the contact gate convert better than the auto-open?".

| Value                    | Where it comes from                       |
| ------------------------ | ----------------------------------------- |
| `auto`                   | The popup's once-per-day auto-open        |
| `url_force`              | `?modal=buyer-club` (paid ad landings)    |
| `fab`                    | The floating button shown after a dismiss |
| `contact_gate_blur`      | The lock over the blurred contact lines   |
| `contact_gate_cta_phone` | The locked "撥打賣家電話" button          |
| `contact_gate_cta_line`  | The locked "加 LINE 聯繫" button          |

The same three `contact_gate_*` values are the `trigger` on
`contact_gate_click`, and a signup that starts there carries them on `sign_up`
as `entry_point` — so the funnel view → click → sign_up can be read per entry point.

---

### 開店人格測驗 (`/quiz`)

The funnel is `quiz_start` → `quiz_answer` (drop-off per `question_number`) →
`quiz_complete` → `quiz_signup` / `quiz_share`, each broken down by
`result_type`. A signup from the quiz also fires the usual `sign_up` and
`verification_email_sent`, both with `entry_point: quiz_shop_type`. No quiz answers are stored anywhere: GA4 is the only
record of which results people get.

- **The result also counts as a page view.** Reaching a result replaces the
  URL with `/quiz?r=<type>` (and 再測一次 / 我也要測 replace it with `/quiz`).
  `AnalyticsTracker` sees the URL change and sends a `page_view` for it, so
  `/quiz?r=<type>` page views ≈ results shown, alongside visits from shared
  links. Read quiz traffic from the events, not from `/quiz` page views.
- **Shared links** open `/quiz?r=<type>`. A visitor coming from one has no
  `quiz_start` until they press 我也要測, which sends
  `entry_point: shared_result` with the `shared_type` they arrived on.

### Email verification — `verification_email_sent` / `email_verified`

The funnel `sign_up` → `verification_email_sent` (`trigger: "signup"`) →
`email_verified` shows how many new accounts finish verifying.

| Parameter     | Value                  | Meaning                                                                            |
| ------------- | ---------------------- | ---------------------------------------------------------------------------------- |
| `trigger`     | `signup`               | Sent automatically right after the account was created                             |
| `trigger`     | `resend`               | The user pressed 「重新寄送驗證信」                                                |
| `entry_point` | _signup `entry_point`_ | With `trigger: "signup"`, the same `entry_point` as that account's `sign_up` event |
| `entry_point` | `verify_email_page`    | Resent from `/verify-email`                                                        |
| `entry_point` | `buyer_club_popup`     | Resent from the buyer club popup's check-your-inbox step                           |
| `entry_point` | `sell_gate`            | Resent from the gate on `/sell`                                                    |
| `entry_point` | `my_listings_gate`     | Resent from the gate on `/my-listings`                                             |
| `entry_point` | `edit_listing_gate`    | Resent from the gate on `/my-listings/edit/[storeId]`                              |
| `delivery`    | `bezold`               | Sent by our server through Brevo, linking to `/auth/action`                        |
| `delivery`    | `firebase`             | Fallback: Firebase's own email, linking through `bezold.firebaseapp.com`           |
| `detected_by` | `page_load`            | Noticed by the automatic re-check (page load or returning to the tab)              |
| `detected_by` | `manual_check`         | Noticed when the user pressed 「我已完成驗證」                                     |

---

### `sell_cta_click` — `cta_location` values

| `cta_location`          | Placement                                                     | Component                                                                                      |
| ----------------------- | ------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `nav`                   | Nav bar "＋ 限時免費刊登" button                              | [`SellButton.tsx`](<../app/(new)/_components/SellButton.tsx>)                                  |
| `hero`                  | Homepage hero "立即免費刊登" link                             | [`HeroSplit/index.tsx`](<../app/(new)/_components/HeroSplit/index.tsx>)                        |
| `seller_cta_section`    | "搶早鳥免費刊登" section button                               | [`SellerCta.tsx`](<../app/(new)/_components/SellerCta.tsx>)                                    |
| `store_example_banner`  | Store-example page banner link                                | [`ExampleBanner.tsx`](<../app/(new)/store-example/_components/ExampleBanner.tsx>)              |
| `my_listings_empty`     | My-listings empty-state link                                  | [`MyListingsContent.tsx`](<../app/(new)/my-listings/_components/MyListingsContent.tsx>)        |
| `home_digital_assets`   | Homepage 04 「我也有數位資產想刊登 ↗」                        | [`DigitalAssets/index.tsx`](<../app/(new)/_components/DigitalAssets/index.tsx>)                |
| `digital_assets_list`   | `/digital-assets` 「免費刊登數位資產」 button                 | [`DigitalAssetResults.tsx`](<../app/(new)/digital-assets/_components/DigitalAssetResults.tsx>) |
| `launch_banner`         | Top banner 「搶先刊登 →」 (pre-launch 數位資產 message)       | [`LaunchBannerRotator.tsx`](<../app/(new)/_components/LaunchBannerRotator.tsx>)                |
| `home_digital_teaser`   | Homepage 04 teaser 「搶先刊登數位資產」 (before launch)       | [`LaunchCtas.tsx`](<../app/(new)/_components/DigitalAssetsLaunch/LaunchCtas.tsx>)              |
| `digital_assets_teaser` | `/digital-assets` teaser 「搶先刊登數位資產」 (before launch) | [`LaunchCtas.tsx`](<../app/(new)/_components/DigitalAssetsLaunch/LaunchCtas.tsx>)              |

Plain-link CTAs use the shared [`SellCtaLink`](<../app/(new)/_components/SellCtaLink.tsx>)
component (NextLink + `trackEvent`). The two auth-branching buttons
(`SellButton`, `SellerCta`) call `trackEvent` inline in their click handlers,
since they route to `/sell` or `/login?redirect=/sell` depending on auth state.

### `acceleration_cta_click` — `plan` values

Fired by every CTA in the seller-facing 頂讓加速包 (acceleration package) flow.
The `plan` param records **which button** was clicked; every CTA opens the same
Google Form (`ACCELERATION_FORM_URL`), so `plan` is the only signal of intent.

| `plan`         | Placement                                                                 | Component                                                                                 |
| -------------- | ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `banner`       | My-listings banner "查看加速方案" link (→ `/acceleration`)                | [`AccelerationBanner.tsx`](<../app/(new)/my-listings/_components/AccelerationBanner.tsx>) |
| `hero`         | `/acceleration` hero "查看加速方案" button (→ Google Form)                | [`HeroPromo.tsx`](<../app/(new)/acceleration/_components/HeroPromo.tsx>)                  |
| `basic`        | 基礎加速包 card "選擇基礎方案" button (→ Google Form)                     | [`PackageGrid.tsx`](<../app/(new)/acceleration/_components/PackageGrid.tsx>)              |
| `hot`          | 熱門加速包 card "選擇熱門方案" button (→ Google Form)                     | [`PackageGrid.tsx`](<../app/(new)/acceleration/_components/PackageGrid.tsx>)              |
| `urgent`       | 急售加速包 card "選擇急售方案" button (→ Google Form)                     | [`PackageGrid.tsx`](<../app/(new)/acceleration/_components/PackageGrid.tsx>)              |
| `listing_card` | 加速包 box on a live /my-listings card "了解加速方案" (→ `/acceleration`) | [`ListingCard.tsx`](<../app/(new)/my-listings/_components/ListingCard.tsx>)               |
| `marquee`      | Last card of the 跑馬燈 "讓你的店出現在這裡" (→ `/acceleration`)          | [`MarqueeTrack.tsx`](<../app/(new)/_components/StoreMarquee/MarqueeTrack.tsx>)            |

> The `banner`, `listing_card` and `marquee` CTAs navigate to the `/acceleration` page (not the form); the
> `hero` / `basic` / `hot` / `urgent` CTAs open the Google Form in a new tab via
> the shared [`AccelerationCta`](<../app/(new)/acceleration/_components/AccelerationCta.tsx>)
> component. Because the form is one shared link, `plan` is how you distinguish
> "clicked the banner" from "clicked the 熱門 plan" in GA4.

### `editor_pick_guide_click` — `location` values

Both entry points into the 編輯精選 rules page fire the same event; `location`
records where the click came from.

| `location`      | Placement                                                | Component                                                                                                |
| --------------- | -------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `home_featured` | Homepage 編輯精選 section "如何成為編輯精選？→" sub-link | [`FeaturedListings.tsx`](<../app/(new)/_components/FeaturedListings.tsx>) (via `SectionTitle` `subLink`) |
| `sell_form`     | Sell-form callout "查看完整入選條件 →"                   | [`SellForm.tsx`](<../app/(new)/sell/_components/SellForm.tsx>)                                           |

> The homepage link renders through the shared
> [`TrackedLink`](../components/refactored/TrackedLink.tsx) (a generic NextLink +
> `trackEvent` wrapper — the design-system successor to `SellCtaLink`); the
> sell-form link calls `trackEvent` inline since `SellForm` is already a client
> component.

---

## Adding a new event

1. Call `trackEvent("event_name", { ...params })` from a client component,
   ideally at the point the action **succeeds** (not on raw click) for
   conversions.
2. Use `snake_case` event and parameter names.
3. Add a row to the reference table above.

---

## Server-side events

`purchase` is the only event sent from the server. No browser is there when ECPay confirms a payment, and ATM / 超商 payments settle days later, so [`lib/payment/purchaseEvent.ts`](../lib/payment/purchaseEvent.ts) posts it to the **GA4 Measurement Protocol**.

- **Attribution.** Just before `/pay` posts to ECPay, it beacons the browser's GA `client_id` (read from the `_ga` cookie) and `session_id` to `POST /api/payments/[paymentId]/checkout-client`. These are stored on the payment per `MerchantTradeNo` (`checkoutClients`). `purchase` uses the paid attempt's IDs, so GA4 and Google Ads credit the visit or ad click that led to it. With no IDs (ad blocker, analytics off), it is sent with a generated `client_id`: the revenue counts, the attribution is lost.
- **User ID.** `user_id` is the payment's `uid`, so the purchase joins the payer's other browsers even when the checkout beacon was lost.
- **Exactly once.** `purchaseEventSentAt` on the payment is claimed in a transaction, so ECPay's retries and admin re-checks never send twice.
- **`GA4_MP_API_SECRET`** (server-only) is the stream's Measurement Protocol API secret. Unset, nothing is sent.
- **Dev never records.** Dev and prod share one measurement ID, so dev posts only to `/debug/mp/collect`, which validates the hit and records nothing, and logs `[ga4] purchase … validated` with GA4's `validationMessages`. In prod, `/mp/collect` answers 2xx even for a bad payload or secret. Check the first real payment in GA4 Realtime.

### Ecommerce items

`begin_checkout` and `purchase` carry the same `items`, built by `planAnalyticsItems()` in [`constant/payment.ts`](../constant/payment.ts) from the payment's `plan`. Item prices always add up to `value`.

| `plan`                      | `items`                                                                                                        | `value` |
| --------------------------- | -------------------------------------------------------------------------------------------------------------- | ------- |
| `listing` (or no plan)      | `listing_fee` 刊登費 500                                                                                       | 500     |
| `bundle` (刊登＋熱門加速包) | `listing_fee` 刊登費 500, `acceleration_hot` 熱門加速包 3,000 (list price 3,200 minus the 200 bundle discount) | 3,500   |

Payments made before plans existed have no `plan` and report as `listing`. To see bundle revenue, break `purchase` down by item ID in GA4 → Reports → Monetization → Ecommerce purchases.

---

## Firebase email links (`/auth/action`)

Firebase's auth emails (verify email, reset password, recover email) used to
link to `bezold.firebaseapp.com/__/auth/action`, whose 「繼續」 button sent
the user back to bezold.com.tw. GA4 recorded that hop as a
`bezold.firebaseapp.com / referral` and, in a new browser, as a brand-new user
(issue #136). [`app/(new)/auth/action`](<../app/(new)/auth/action/page.tsx>)
handles those links on our own domain instead:

- `verifyEmail` applies the code and hands off to `/verify-email`, which fires
  `email_verified` as before.
- `resetPassword` shows our new-password form, then `/login?reset=done`.
- `recoverEmail` restores the old address and links to `/login`.
- Only the continue URL's path is followed (`nextPath()` in
  [`lib/auth/action.ts`](../lib/auth/action.ts)), never another site.
- The page is in `ANALYTICS_BLOCKED_PATHS`: its URL carries the one-time
  `oobCode`.

**Who sends the emails.** Firebase refuses to change this project's custom
action URL (`EMAIL_TEMPLATE_UPDATE_NOT_ALLOWED`, 2026-12-13), so the verify
and reset emails are sent by us instead:
[`/api/auth/verification-email`](../app/api/auth/verification-email/route.ts)
(signed-in member) and
[`/api/auth/password-reset-email`](../app/api/auth/password-reset-email/route.ts)
(public) create the link with the Admin SDK, rewrite it to
`{NEXT_PUBLIC_APP_URL}/auth/action?mode=…&oobCode=…` (`ownActionLink()` in
[`lib/auth/actionLink.ts`](../lib/auth/actionLink.ts)) and send it through
Brevo from hello@bezold.com.tw. Each address gets one email of each type a
minute and 10 a day (`mockAuthEmail` / `prodAuthEmail`, Admin SDK only); an
unknown address on the reset endpoint answers like a known one. If Brevo or
`NEXT_PUBLIC_APP_URL` is missing or the send fails, the browser falls back to
Firebase's own email, whose link still goes through firebaseapp.com —
`verification_email_sent` says which one went out (`delivery`). Preview the
emails with `node scripts/preview-auth-emails.mjs`.

To test a link locally, replace its origin with `http://localhost:3000` (dev
emails already use the dev `NEXT_PUBLIC_APP_URL`).

`bezold.firebaseapp.com` also stays in GA4's 「不需要的參照連結網址」 for those
older links.

---

## Dev / prod separation

Both environments share one measurement ID. Dev vs prod is separated **in GA4
reports** using the built-in **Hostname** dimension:

- `hostname = localhost` → development
- `hostname = <your domain>` → production

Add a report comparison/filter on Hostname (exclude `localhost` to see prod
only). No code or env changes are required for this.

---

## GA4 console setup (not code)

- **Key events (重要活動):** mark `sign_up`, `store_listing_submit`,
  `purchase` and `quiz_signup` as key events (Admin → Key events) so they
  count as conversions.
- **Measurement Protocol secret:** Admin → Data streams → (web stream) →
  Measurement Protocol API secrets → Create. Put it in Vercel Production as
  `GA4_MP_API_SECRET` and redeploy.
- **Google Ads:** link the Ads account (Admin → Product links → Google Ads
  links), then in Google Ads → Goals → Conversions → New → Import → Google
  Analytics 4, import `purchase` and `quiz_signup`. Keep Ads auto-tagging
  on. The site has no Google Ads tag; Ads gets the 刊登費 and quiz signup
  conversions from GA4.
- **Custom dimensions:** to break reports down by `cta_location`, `plan`,
  `category`, `city`, or the quiz's `result_type`, `question_number`,
  `method` and `shared_type`, register each as an event-scoped custom dimension
  (Admin → Custom definitions). Events still record without this; the params
  just won't be available as report dimensions until registered.
- **Reporting identity:** Admin → Data display → Reporting identity →
  混合 (Blended), so reports use `user_id` to join a user's devices.
- **DebugView:** use Admin → DebugView (or the Realtime report) to confirm event
  names and parameters arrive exactly as expected.

---

## Admin reporting

The admin reads these events back per store through the GA4 Data API:

- **Store List** (`/admin/store/list`): 總瀏覽數 and 累計解鎖聯絡點擊率 columns.
- **Store Analytics** (`/admin/store/analytics`): 7 / 30 / 90-day KPIs,
  ranking and per-store trend.

Both call `GET /api/admin/store-analytics?range=7|30|90`:

- The endpoint is admin-only (`verifyAdminToken`).
- It makes one `batchRunReports` call, cached for 1 hour per range
  (`unstable_cache`).
- Code: [`lib/analytics/`](../lib/analytics) (constants in
  [`constant/storeAnalytics.ts`](../constant/storeAnalytics.ts)).

### Metric definitions

| Metric                     | Source                                                                                          | Window                                                     |
| -------------------------- | ----------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| 總瀏覽數                   | `screenPageViews` on `/store/{storeId}`                                                         | `2026-07-04` (page-view tracking start) → yesterday        |
| 累計解鎖聯絡點擊率         | `contact_gate_click` ÷ `contact_gate_view` on `/store/{storeId}`                                | `2026-09-19` (contact-gate tracking start) → yesterday     |
| 瀏覽 / 不重複訪客 (period) | `screenPageViews` / `activeUsers`                                                               | last 7 / 30 / 90 full days, ending yesterday (Asia/Taipei) |
| 較前期                     | current vs previous same-length window                                                          | `—` when the previous window has 0                         |
| 會員聯絡                   | `seller_contact_phone` + `seller_contact_line` + `seller_contact_threads` on `/store/{storeId}` | same period window; recorded from `2026-10-10` (PR #78)    |

- Stores are matched by `pagePath`, so no `store_id` custom dimension is
  needed.
- Member contact taps use one event per channel (instead of a `channel`
  param), so the admin can split by channel without registering a GA4 custom
  dimension. Copying a number shown as plain text in the contact block is not
  tracked; only the buttons are.
- The contact gate only shows to logged-out visitors, so the click rate covers
  logged-out visitors only.
- GA4 data lags 24–48 hours.

### Hostname filter

Every report is filtered to the hostname of `NEXT_PUBLIC_APP_URL`:

- `npm run dev` → `localhost`
- Vercel production → `www.bezold.com.tw`
- Staging (`dev.bezold.com.tw`) shows little or no data, which is expected.

### Setup

1. **Google Cloud** (project `bezold`): enable **Google Analytics Data API**.
2. **GA4** → Admin → Property access management: add the service account in
   `FIREBASE_SERVER_CLIENT_EMAIL` as **Viewer**.
3. Set `GA4_PROPERTY_ID` (numeric property ID, server-only) in `.env`,
   `.env.development` and Vercel. Without it the endpoint returns 503 and the
   admin shows `—` / an error alert.
