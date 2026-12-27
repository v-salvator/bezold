# Tasks: 加速包店家跑馬燈

Spec: [`SPEC.md`](../SPEC.md) · Plan: [`tasks/plan.md`](plan.md)

Every task ends with `npx prettier --write` on the changed files, then:

```bash
npm run test:unit
npx eslint --no-eslintrc -c .eslintrc.json --ext .ts,.tsx app components constant types utils hooks lib firebase atoms
npm run build
```

Nothing is pushed until the user has reviewed. Before any dev-server check, confirm `.env.development` has `NEXT_PUBLIC_ENV_VERSION="dev"`.

---

## Phase 1: Foundation

### Task 1: Public store data no longer carries 加速包 records

**Description:** Move `omitSellerContact` to `utils/storeContact.ts` so it can be unit tested, and make it drop `acceleration` and `marquee`. Prove sellers cannot write `marquee`.

**Acceptance criteria:**

- [x] `omitSellerContact` drops `acceleration` and `marquee`, and everything it did before is unchanged
- [x] Existing imports from `@/utils/store` still work
- [x] Rules tests: a seller cannot create or change `marquee`; an admin can set and delete it

**Verification:**

- [x] New tests in `tests/unit/storeContact.test.ts` fail first, then pass
- [x] `npm run test:rules` passes with no change to `firestore.rules`

**Dependencies:** None · **Scope:** M
**Files:** `utils/storeContact.ts`, `utils/store.ts`, `types/Store.ts`, `tests/unit/storeContact.test.ts`, `tests/rules/stores.test.ts`

### Task 2: One helper knows who is in the 跑馬燈 and until when

**Description:** Add `marqueeDays` to the plans and the pure helpers: period and state, who shows, starting point by minute, and the four-field item. Convert `marquee.startedAt` to a `Date` where the other dates are converted.

**Acceptance criteria:**

- [x] Every row of the spec's "Who is in the row" table gives the right answer, including 7 days for 基礎 and the later of two periods
- [x] The starting point moves each minute and no store is lost or repeated
- [x] A `MarqueeItem` has exactly `id`, `name`, `place` and `price`

**Verification:**

- [x] `tests/unit/marquee.test.ts` fails first, then passes, with checks just before and just after 7 and 30 days
- [x] `tests/unit/payment.test.ts` covers the new date conversion

**Dependencies:** Task 1 · **Scope:** M
**Files:** `utils/marquee.ts`, `constant/acceleration.ts`, `utils/payment.ts`, `tests/unit/marquee.test.ts`, `tests/unit/payment.test.ts`

### Checkpoint: Foundation

- [x] Unit tests, rules tests, lint and build pass
- [x] Nothing visible on the site has changed

---

## Phase 2: The row

### Task 3: Paid stores show on the home page, standing still

**Description:** Load running stores with the two queries, cache them for 60 seconds, and render the C2 row under the menu.

**Acceptance criteria:**

- [x] An approved bundle store shows with 縣市＋區 (or digital types), name and price, and links to its page; the seller card links to `/acceleration`
- [x] With no running store, or when the query fails, the row is absent and the page looks as it does today
- [x] The page data holds only the four item fields

**Verification:**

- [x] Browser on dev (Firestore emulator, so no shared mock data was edited) with 0, 1 and 8 stores, desktop and 375px, compared with C2 in `marquee-preview.html`
- [x] The HTML has no `paymentId`, `acceleration` record or seller contact

**Dependencies:** Task 2 · **Scope:** M
**Files:** `firebase/serverUtils/marquee.ts`, `firebase/serverUtils/index.ts`, `app/(new)/_components/StoreMarquee/index.tsx`, `StoreMarquee.module.css`, `app/(new)/page.tsx`

### Task 4: The row scrolls and can be stopped

**Description:** Add the client part: measure, scroll only when the cards do not fit, loop without a seam, and pause.

**Acceptance criteria:**

- [x] It scrolls only when the cards are wider than the space, and measures again after a resize or font load
- [x] It pauses on hover, on keyboard focus and with the button; under reduced motion it starts paused and can be scrolled by hand
- [x] The second copy is hidden from screen readers and from the Tab key, and the page does not shift

**Verification:**

- [x] Browser: the loop point, mouse, touch, keyboard and reduced motion, desktop and 375px
- [x] No console errors or hydration warnings

**Dependencies:** Task 3 · **Scope:** S
**Files:** `StoreMarquee/MarqueeTrack.tsx`, `StoreMarquee/index.tsx`, `StoreMarquee.module.css`

### Task 5: The row is on 我要找店 and 數位資產, and clicks are counted

**Description:** Render it on the other two pages and send the click events.

**Acceptance criteria:**

- [x] The row shows on `/store-list` (also with filters and on page 2) and `/digital-assets`, and on no other page
- [x] A store click sends `marquee_store_click` with `store_id` and `page`; the seller card sends `acceleration_cta_click` with `plan: "marquee"`
- [x] `docs/analytics-events.md` describes both

**Verification:**

- [x] Browser: both pages, plus `/sell`, `/store/[id]` and `/faq` without the row
- [x] The events appear with the right parameters when clicked

**Dependencies:** Task 4 · **Scope:** M
**Files:** `store-list/page.tsx`, `digital-assets/page.tsx`, `StoreMarquee/*`, `docs/analytics-events.md`

### Checkpoint: The row

- [x] A bundle store shows on all three pages, and leaves after it is marked sold
- [ ] User looks at it in the browser (moved to the final review: `/build auto` runs without stops)

---

## Phase 3: Admin and seller copy

### Task 6: Admin can turn a Google Form store on and off

**Description:** Add a 跑馬燈 section to the Store List drawer. 開啟 asks for the plan, 關閉 asks for confirmation.

**Acceptance criteria:**

- [x] An approved store can be turned on as 基礎 7 天, 熱門 30 天 or 急售 30 天, and shows the plan, dates and days left
- [x] It can be turned off, or turned on again after it ended
- [x] A bundle store shows its days with no button; an unapproved store shows 「上架後才能開啟」

**Verification:**

- [x] Browser on dev, signed in as a throwaway admin on local emulators: on, off, and the drawer still right after a reload
- [x] The store appears on `/store-list` within about two minutes, and leaves after it is turned off

**Dependencies:** Tasks 2 and 5 · **Scope:** M
**Files:** `app/admin/store/_components/MarqueeSection.tsx`, `StoreDetailDrawer.tsx`, `app/admin/store/list/page.tsx`, `firebase/clientUtils/store.ts`

### Task 7: Sellers are told the 加速包 includes the 跑馬燈

**Description:** Add the feature line to the three plans, the pay step note and the bundle payment email.

**Acceptance criteria:**

- [x] `/acceleration` shows 「跑馬燈曝光 7 天」 on 基礎 and 「跑馬燈曝光 30 天」 on 熱門 and 急售, built from `marqueeDays`
- [x] The `/sell` pay step mentions it for stores and digital assets
- [x] The bundle email mentions it in HTML and text; the normal payment email does not promise it

**Verification:**

- [x] `tests/unit/paymentEmail.test.ts` extended; email previewed with `node scripts/preview-payment-emails.mjs`
- [x] Browser: `/acceleration` and pay step, desktop and 375px (`/my-listings` shows only the first feature line, which did not change)

**Dependencies:** Task 2 · **Scope:** M
**Files:** `constant/acceleration.ts`, `sell/_components/PayStep/index.tsx`, `lib/payment/emailTemplates.ts`, `tests/unit/paymentEmail.test.ts`

---

## Phase 4: Finish

### Task 8: Full check and PR prep

**Description:** Check the whole feature against the spec, restore the mock data, and prepare the screenshots.

**Acceptance criteria:**

- [x] Spec success criteria 1–9 checked, with anything unchecked listed
- [x] `CLAUDE.md` mentions the row and the admin-only `marquee` field
- [x] Shared mock data untouched (local emulators only); `marquee-preview.html` not committed

**Verification:**

- [x] Unit tests, rules tests, lint and build pass
- [x] `/api/stores/[storeId]` for a bundle store has no `acceleration` or `marquee`

**Dependencies:** Tasks 5, 6 and 7 · **Scope:** S
**Files:** `CLAUDE.md`, `SPEC.md`, `tasks/todo.md`

### Checkpoint: Complete

- [ ] User review → push and PR, with before/after screenshots of the three pages, `/acceleration`, the pay step and the admin drawer
- [ ] After deploy, the user turns on the Google Form stores that should show
