# Spec: 加速包店家跑馬燈

Status: **approved** (2026-12-27), shipped as C2 in #149. After seeing C2 in production the user switched the look to **B**; this spec describes B.

The previous spec (數位資產頂讓收費方式比照一般頂讓) has shipped (#148); it lives in git history.

## Objective

A seller who pays for a 頂讓加速包 gets their listing in the red banner at the top, one store at a time: 7 days for 基礎加速包, 30 days for 熱門 and 急售. Buyers see it on the pages where they look for stores.

The look is **B** from `marquee-preview.html`: the existing 40px red banner, changing every 4 seconds. It adds no height to the page.

### User stories

- **Seller:** I paid for a 加速包 and my listing is live, so buyers see it in the 跑馬燈 for the days my plan includes.
- **Buyer:** I see 地區, 店名 and 價格 of one store at a time (店名 and 價格 on a phone), can stop it, and can click through to the store.
- **Admin:** bundle stores appear on their own. For a Google Form order, I pick the plan and turn the store on, see how many days are left, and can turn it off.

### Decisions (confirmed 2026-12-27)

| Question     | Decision                                                                                                                    |
| ------------ | --------------------------------------------------------------------------------------------------------------------------- |
| UI           | B: paid stores take turns in the red banner, after the 數位資產 announcement.                                               |
| Which stores | 刊登＋熱門加速包 automatically; Google Form orders through an admin switch.                                                 |
| How long     | 基礎 7 days (same as its 站內置頂); 熱門 and 急售 30 days.                                                                  |
| Which pages  | `/`, `/store-list`, `/digital-assets`                                                                                       |
| Seller copy  | 「跑馬燈曝光 7 天」 on 基礎, 「跑馬燈曝光 30 天」 on 熱門 and 急售; also the `/sell` pay step and the bundle payment email. |

### Assumptions (correct me if wrong)

1. Bundle: the 30 days are the existing 加速包 period (`accelerationWindow`), from the later of approval and payment. Admin switch: 7 or 30 days, by plan, from the moment it is turned on.
2. Only **approved** listings show. A listing that is sold, sent back to review, rejected or drafted leaves the row; the days keep counting, and it returns if approved again in time.
3. Digital assets that paid also show, with their type (電商 · 社群) where a store shows 地區.
4. With no running store the banner shows only the announcement, as before.
5. Bundles already running at release show for the days they have left. Past Google Form orders show only if you turn them on.
6. A bundle listing has no off switch. A refund does not remove it by itself; today bundle refunds are for rejected listings, which never show.

## Behaviour

### Who is in the row

A pure helper decides, so unit tests can pin it:

| Listing                                                      | Shown                     |
| ------------------------------------------------------------ | ------------------------- |
| Approved, bundle period running                              | Yes                       |
| Approved, switched on as 基礎, less than 7 days ago          | Yes                       |
| Approved, switched on as 熱門 or 急售, less than 30 days ago | Yes                       |
| Both of the above                                            | Once, until the later end |
| Bundle paid, not approved yet                                | No                        |
| Pending, rejected, draft, sold, or no status                 | No                        |
| Both periods over, or never paid                             | No                        |

- **Order:** a stable order whose starting point moves one place each minute, so no seller is always first or last.
- **Freshness:** the list is cached for 60 seconds and shared by the three pages. A change shows within about a minute or two on `/store-list` and `/digital-assets`. The home page is rebuilt on the first visit after 60 seconds, so that one visitor can still see the older row.
- **Failure:** if the query fails, the banner shows only the announcement and the page still loads.

### Data

One new optional admin-only field on `Store` / `StoreDoc`:

```ts
// * admin turned the 跑馬燈 on for a Google Form 加速包
marquee?: { plan: AccelerationPlanId; startedAt: Date }; // * "basic" | "hot" | "urgent"
```

- Each plan in `ACCELERATION_PLANS` gains `marqueeDays` (7 / 30 / 30). The end date is derived from it, never stored, and the feature text is built from it, so copy and behaviour cannot drift.
- `mapStoreDoc` and the client `storeConverter` convert it to a `Date`.
- Read: two queries, `acceleration.source == "bundle"` and `marquee.startedAt >= now − 30 days` (the longest plan), merged by id. The exact period per plan is then checked in memory. Both use Firestore's automatic single-field indexes, so `firestore.indexes.json` does not change.
- Rules: no change. Admins may already write any store field and sellers only listed ones. New tests prove a seller cannot set or change `marquee`.
- The seller forms do not get this field.

The browser receives only this, never the store document:

```ts
type MarqueeItem = { id: string; name: string; place: string; price: string };
```

`place` is 縣市＋區 or the digital types, never the street address. `price` uses the existing `formatPriceRange` (NT$ 168 萬, 面議, 免頂讓金).

**Fix included:** `omitSellerContact()` does not remove `acceleration`, although its type says admin-only. Public store responses can therefore include the payment id and paid time. It will drop both `acceleration` and `marquee`.

### The banner

- The announcement is first, then each store, 4 seconds each, sliding up. With only the announcement it stands still, with no counter or button.
- Holds on hover and keyboard focus, and has a visible pause / play button (WCAG 2.2.2) next to a 「4/9」 counter.
- With `prefers-reduced-motion` it starts paused; the button plays it, without the slide animation.
- Only the slide on show can be focused; the others are `aria-hidden`.
- At ≤ 720px 地區, 「看店家 →」 and the counter are hidden so the name and price fit.
- Long names are cut with 「…」.
- A store opens `/store/{id}`.

### Admin (Store List drawer)

A 跑馬燈 line for each store:

| State                  | Shows                                     | Action                                         |
| ---------------------- | ----------------------------------------- | ---------------------------------------------- |
| Bundle running         | 跑馬燈・剩 N 天（隨熱門加速包）           | None                                           |
| Switched on            | Plan, start and end date, 跑馬燈・剩 N 天 | 關閉                                           |
| Approved, off or ended | 未開啟 / 已結束                           | 開啟: pick 基礎 7 天, 熱門 30 天 or 急售 30 天 |
| Not approved           | 上架後才能開啟                            | Disabled                                       |

開啟 and 關閉 ask for confirmation. Turning on after it ended starts a new period. To correct a wrong plan, turn it off and on again.

### Copy

| Where                           | Change                                                                                                                                                   |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `constant/acceleration.ts`      | 「跑馬燈曝光 7 天」 (基礎) or 「跑馬燈曝光 30 天」 (熱門, 急售) in `features`, after the 置頂 line. `/acceleration` and `PlanChoice` read it from there. |
| `/sell` pay step preview note   | Mentions 跑馬燈 with 置頂 and Google 廣告, for stores and digital assets                                                                                 |
| `lib/payment/emailTemplates.ts` | The bundle note mentions 跑馬燈                                                                                                                          |

### Analytics (`docs/analytics-events.md`)

- New `marquee_store_click` with `store_id` and `page` (`home`, `store_list`, `digital_assets`).

## Tech Stack

Next.js 14 App Router, TypeScript, CSS Modules + Tailwind, Ant Design (admin), Firebase. No new dependency, index, rule or environment variable. One new Firestore field.

## Commands

```bash
nvm use
npm run dev
npm run test:unit
npm run test:rules   # emulators, Java 21
npx eslint --no-eslintrc -c .eslintrc.json <changed files>   # lint inside a worktree
npx prettier --write <changed files>
npm run build
```

## Project Structure

```
app/(new)/_components/StoreMarquee.tsx       → server: loads the items
app/(new)/_components/LaunchBannerRotator.tsx → client: the banner, announcement then stores
app/(new)/page.tsx, store-list/, digital-assets/  → render it in place of LaunchBanner
firebase/serverUtils/marquee.ts              → the two queries + 60 s cache
firebase/clientUtils/store.ts                → admin on / off writes, date conversion
utils/marquee.ts                             → pure helpers: period, who shows, order, item shape
utils/store.ts                               → omitSellerContact drops both fields
app/admin/store/_components/                 → 跑馬燈 line in the drawer
tests/unit/marquee.test.ts                   → new
tests/unit/storeContact.test.ts, tests/rules/stores.test.ts → extended
```

## Code Style

Pure helpers use relative runtime imports, take `now` as an argument, and explain the why in `// *` comments:

```ts
// * a listing leaves the row the moment it stops being buyable, even with
// * paid days left
export const isInMarquee = (store: MarqueeSource, now = new Date()) =>
  store.status === STORE_STATUS.APPROVED &&
  marqueeWindow(store, now).state === MARQUEE_STATE.RUNNING;
```

An element with a CSS module class takes no Tailwind classes. Use `cn()` for conditional classes.

## Testing Strategy

- **Unit, written first:** every row of the "Who is in the row" table; the 7-day and 30-day edges just before and just after; the later of two periods; order moves by minute and keeps every store; an item has exactly four keys; `omitSellerContact` drops both fields.
- **Rules:** a seller cannot create or update `marquee`; an admin can set and delete it.
- **Browser (dev, mock data):** 0, 1 and 8 stores at 375px and desktop on the three pages; pause button, hover, keyboard, reduced motion; admin on and off.
- **PR:** before/after screenshots of the three pages, `/acceleration`, the pay step and the admin drawer.

## Boundaries

- **Always:** send the browser only `MarqueeItem`; use `COLLECTIONS.STORE`; run unit tests, rules tests, lint, prettier and build before handing over; let the user review before committing.
- **Ask first:** showing it on more pages; changing prices or the 7 / 30 days; any other new Firestore field; reading or writing prod data.
- **Never:** show a listing that is not approved; put seller contact, street address or payment data in the row; edit rules or indexes in the Firebase console; push to `main`; commit `marquee-preview.html`.

## Success Criteria

1. An approved listing with a running bundle appears on the three pages with no admin action, and is gone after its 30 days.
2. An admin can turn on an approved Google Form store; it shows for 7 days (基礎) or 30 days (熱門, 急售), or until turned off.
3. A listing marked sold or sent back to review leaves the row within the freshness times above.
4. With no running store, the three pages look as they do today.
5. Other pages keep the banner with only the announcement.
6. The row can be paused by mouse, touch and keyboard, does not move by itself under reduced motion, and causes no layout shift.
7. Neither the page data nor `/api/stores/*` contains the store's `acceleration` or `marquee` field.
8. All three plans, with the right number of days, the pay step and the bundle email mention the 跑馬燈.
9. Unit tests, rules tests, lint and build pass.

## Rollout (the user)

Merge and deploy; no Firebase deploy is needed. Then turn on any Google Form stores that should show.

## Known limits

- With many stores the loop is long: 8 stores take 36 seconds, so a short visit does not show them all. The changing start point spreads this fairly.
- Sellers do not see their 跑馬燈 days on `/my-listings` for Google Form orders; bundle sellers see the same 30 days in the existing 熱門加速包 box.
- Clicks are in GA4, but admin store analytics does not show them.

## Open Questions

None. Please check the assumptions above.
