# Tasks: 開店人格測驗 /quiz (issue #134)

Spec: [`SPEC.md`](../SPEC.md) · Plan: [`tasks/plan.md`](plan.md)

Every task ends with: prettier on changed files, `npm run build`, lint (`npx eslint --no-eslintrc -c .eslintrc.json --ext .ts,.tsx app components constant types utils hooks lib firebase`), `npm run test:unit`, the user's review, then a local commit. Nothing is pushed until the user says so. Before any signup in dev, confirm `.env.development` has `NEXT_PUBLIC_ENV_VERSION=dev`.

## Setup

### T0: Sync and commit the spec

**Acceptance criteria:**

- [x] Branch fast-forwarded to `origin/main` (`50c30ed`, #140)
- [x] `SPEC.md`, `tasks/plan.md`, `tasks/todo.md` committed
- [x] `nvm use`; dev server on :3000 reads the mock collections

**Verification:** `git log --oneline -3`; `npm run test:unit` passes on the synced branch

**Files:** `SPEC.md`, `tasks/plan.md`, `tasks/todo.md`

## Phase 1: Quiz logic

### T1: Quiz copy and scoring

**Description:** The prototype's questions, results and palettes as data, and the scoring, prefill and store-list mapping as pure functions.

**Acceptance criteria:**

- [x] `constant/quiz.ts`: `TYPE_ORDER`, `QUESTIONS` (10, each option `{ label, types }`, questions 7–9 with `key: budget | store_type | region`), `RESULTS` (5, every field of the prototype's `T`: `no`, `name`, `sign`, `tag`, `desc`, `fit`, `good`, `warn`, `ask`, `palette`), `INTRO_PALETTE`. Copy byte-identical to the issue
- [x] `utils/quiz.ts`: `scoreAnswers`, `pickWinner`, `scorePercentages`, `parseResultType`, `answerLabel(answers, key)`, `toBuyerPrefill(answers)` → `{ category, budgetKey }`, `toStoreListParams(answers)` → `URLSearchParams`
- [x] Relative imports only

**Verification:**

- [x] `npm run test:unit`: `tests/unit/quiz.test.ts`. Scoring per option, question 9 adds nothing, every tie pair follows `TYPE_ORDER`, % with total 0, `parseResultType` (valid / invalid / array / undefined), prefill and store-list params for every 店型 × 預算 option, data guards (10 questions, all types reachable, each result complete)
- [x] A script check: copy strings match the prototype file extracted from the issue

**Dependencies:** T0

**Files:** `constant/quiz.ts`, `utils/quiz.ts`, `tests/unit/quiz.test.ts`

### Checkpoint A

- [x] Unit tests pass (222 copy fields checked against the prototype)

## Phase 2: Quiz page

### T2: Illustration, card and intro

**Description:** `/quiz` renders the prototype's intro inside the site shell.

**Acceptance criteria:**

- [x] `ShopIllustration` renders the prototype's SVG for any palette (intro 頂讓中 with shutter, night stars and moon, noren variant)
- [x] `QuizCard` shows `NO. xx`, the illustration, a title and subtitle, and BEZOLD.COM.TW
- [x] `/quiz` shows `LaunchBanner`, `SiteNav activeLink="開店測驗"`, the intro (title, lead, 開始測驗, meta chips, 3 steps), `SiteFooter`
- [x] Two-column on desktop, stacked at 375 px, no sideways scroll

**Verification:** Browser at 1440 and 375 px beside the prototype on :4310

**Dependencies:** T1

**Files:** `app/(new)/quiz/page.tsx`, `app/(new)/quiz/_components/ShopIllustration.tsx`, `QuizCard.tsx` (+ css), `QuizIntro.tsx` (+ css), `QuizApp/index.tsx` (+ css)

### T3: Questions and own result

**Description:** The quiz runs from 開始測驗 to a result, the URL becomes `?r=<type>`, and reload keeps the result.

**Acceptance criteria:**

- [x] `question` view: `n / 10` progress, options as buttons, choosing one advances, 上一題 goes back keeping the earlier answer highlighted
- [x] `result` view: card, name, tag, description, fit chips, % bars sorted high to low with the winner marked, 優勢, 地雷, 接店前先問, 重新測驗. Placeholders where the buyer club block and share button go (T6, T7)
- [x] On result: `history.replaceState` to `/quiz?r=<type>`; answers saved to `sessionStorage` `quizLastResult`
- [x] Reload on `?r=<own type>` shows `result`; 重新測驗 clears storage and returns to `/quiz`
- [x] Events: `quiz_start` (`entry_point: intro`), `quiz_answer` (`question_number`), `quiz_complete` (`result_type`)

**Verification:** Browser run to all 5 results; GA4 DebugView (or a `trackEvent` console check) shows the 3 events; 375 px

**Dependencies:** T2

**Files:** `QuizApp/index.tsx`, `QuizQuestion.tsx` (+ css), `QuizResult.tsx` (+ css)

### T4: Shared result

**Description:** `/quiz?r=<type>` from someone else's link shows that card first.

**Acceptance criteria:**

- [x] With no matching saved result: card, name, tag, description, fit chips, 「朋友測出來是 X，你呢？」, 我也要測 → `question` view
- [x] No % bars, no buyer club block
- [x] `quiz_start` with `entry_point: shared_result`, `shared_type`
- [x] Invalid `r` → intro; no flash between shared and own result

**Verification:** Browser: each of the 5 `?r=` links in a fresh tab, then after a completed quiz of a different type

**Dependencies:** T3

**Files:** `QuizSharedResult.tsx` (+ css), `QuizApp/index.tsx`

### Checkpoint B

- [x] All 5 results reachable; reload and shared views right; 375 px clean
- [x] The user compares the look with the prototype

## Phase 3: Buyer club

### T5: Extract `BuyerClubForm`

**Description:** Move the buyer club form out of the popup into a shared component, with no visible or behavioural change on store pages.

**Acceptance criteria:**

- [x] `app/(new)/_components/BuyerClubForm/` holds the fields, validation, submit via `signup()`, error map, `VerifyStep`, and their CSS
- [x] Props: `source`, `redirectPath`, `initialValues` (`category`, `budgetKey`), copy (`title`, `subtitle`, `submit`, `submitLoading`, `verifyContext`), `onSubmitStart`, `onSignedUp`, `onSubmitFailed`, `onVerifyDone`
- [x] The popup keeps auto-open, daily cap, FAB, modal, aside, Escape, scroll lock, `keepOpenAfterSignup`; digital-asset preselect still works
- [x] `sign_up` still sends the popup's `entry_point` values

**Verification:** On a store page (signed out, 127.0.0.1): auto-open, validation messages, close → FAB → reopen keeps typed values, impression/dismiss events. **Not yet run:** a full dev signup (it creates a Firebase Auth account in the shared project and sends a real Brevo email — needs the user's OK). Screenshots vs `main` in T10

**Dependencies:** T0

**Files:** `app/(new)/_components/BuyerClubForm/index.tsx`, `BuyerClubForm.module.css`, `app/(new)/store/[storeId]/_components/BuyerClubPopup.tsx`, `BuyerClubPopup.module.css`

### T6: Buyer club block on the result page

**Description:** The own result page invites the visitor into the buyer club.

**Acceptance criteria:**

- [x] Signed out: heading 「符合「{name}」的店，一上架就通知你」 + the prototype's lede with budget and region; `BuyerClubForm` with `source: "quiz_shop_type"`, `redirectPath: /quiz?r=<type>`, prefill from `toBuyerPrefill`, submit 「免費加入買家俱樂部 →」
- [ ] After signup: the 驗證信箱 step stays (no jump to the signed-in view); `quiz_signup` with `result_type` _(built; live check needs the user's OK — real Firebase Auth account + Brevo email)_
- [ ] `auth/email-already-in-use`: 「此電子信箱已被註冊」 plus a 登入 link to `/login?redirect=<encoded /quiz?r=type>` _(built; live check needs the user's OK — real Firebase Auth account + Brevo email)_
- [x] Signed in: 「看符合你的頂讓店 →」 to `/store-list?<toStoreListParams>`
- [x] Nothing renders in the block until auth resolves

**Verification:** Dev signup lands a `mockUser` doc with `fromBuyerClub: true`, `buyerProfile`; the member shows in `/admin/buyer-profiles`; repeat Email → login → back on the result with the link; the link's filters on `/store-list`

**Dependencies:** T3, T5

**Files:** `app/(new)/quiz/_components/QuizBuyerClub.tsx` (+ css), `QuizResult.tsx`, `BuyerClubForm/index.tsx` (login link slot, if needed)

### Checkpoint C

- [ ] Store page popup unchanged; quiz signup, repeat-Email and signed-in paths work

## Phase 4: Share

### T7: Share button

**Acceptance criteria:**

- [x] 「分享結果」: `navigator.share({ title, text, url })` where available, otherwise copy the prototype's share text with `${NEXT_PUBLIC_APP_URL}/quiz?r=<type>` and show 「已複製，貼到 Threads 或 LINE 吧。」
- [x] `quiz_share` with `result_type`, `method: native | copy`; none on `AbortError`
- [x] Clipboard failure shows the text so it can be copied by hand (as the prototype does)

**Verification:** Browser on mobile emulation and desktop

**Dependencies:** T3

**Files:** `QuizResult.tsx` (+ css)

### T8: OG images and metadata

**Acceptance criteria:**

- [x] `public/quiz/og.png` and `og-{night,slow,cash,craft,scale}.png`: 1200×630, < 300 KB, real fonts (not fallback)
- [x] `scripts/quiz-og/README.md` holds the render commands; the images are captured from the dev-only page `app/(new)/quiz/og-preview` (404 in production), which reuses the real illustration and fonts instead of a separate HTML template
- [x] `generateMetadata`: title, description, `og:image`, Twitter card per the spec's table; canonical `/quiz`

**Verification:** `curl -s "localhost:3000/quiz?r=<type>" | grep -E 'og:|twitter:|canonical'` for all 6; `sips -g pixelWidth -g pixelHeight` and `ls -l` on the PNGs; the user approves the images _(pending: shown in the end-of-run summary)_

**Dependencies:** T1 (T2 for the look)

**Files:** `app/(new)/quiz/page.tsx`, `scripts/quiz-og/template.html`, `scripts/quiz-og/README.md`, `public/quiz/*.png`

### Checkpoint D

- [ ] Share works; 6 URLs serve the right tags; user approved the images

## Phase 5: Nav and docs

### T9: 開店測驗 nav tab

**Acceptance criteria:**

- [x] `navLinks` gets `{ label: "開店測驗", href: "/quiz" }` after 我要頂出
- [x] Phone/tablet row: sideways scroll, no wrap, no visible scrollbar, left-aligned with a fixed gap; the page never scrolls sideways
- [x] The active link is scrolled into view on load
- [x] Desktop row stays on one line at 1024 px, signed in and signed out (~64 px to spare, so the gap is unchanged)

**Verification:** Browser at 375, 768, 1024, 1440 px on `/`, `/quiz`, `/faq`; `document.documentElement.scrollWidth` equals the viewport width

**Dependencies:** T0

**Files:** `app/(new)/_components/SiteNav.tsx`, `app/(new)/_components/NavScrollRow.tsx`, `components/refactored/Link.tsx` (`aria-current="page"` on the active link)

### T10: Docs and full verification

**Acceptance criteria:**

- [x] `docs/analytics-events.md`: the 5 quiz events, their parameters, the custom dimensions to register, and the GA4 key event → Google Ads import step
- [x] Every success criterion in `SPEC.md` checked _(7 of 11 ticked; the live signup, repeat Email, GA4 DebugView and popup screenshots are annotated there)_
- [ ] _(at PR time)_ PR body notes the dropped 「後台看得到…結果類型」 item and the GA4 / Ads console steps; before/after screenshots per CLAUDE.md

**Verification:** `npm run build`, lint, `npm run test:unit`; the spec's manual checklist

**Dependencies:** T1–T9

**Files:** `docs/analytics-events.md`, `SPEC.md` (checkboxes)

### Checkpoint E

- [ ] User review before push and PR
