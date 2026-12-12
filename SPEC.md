# Spec: 開店人格測驗 /quiz — 導流買家俱樂部 (issue #134)

Status: approved (2026-12-13). Ships as **one PR**. Tracks [v-salvator/bezold#134](https://github.com/v-salvator/bezold/issues/134).

The previous spec (付費刊登來源追蹤, #136) has shipped (#138–#140); it lives in git history.

## Objective

Marketing wants a shareable 「你適合接哪種店？」 quiz on bezold.com.tw. People reach it from Threads / IG / LINE share links, get one of 5 開店人格 results, and the result page invites them to join the **buyer club**. The buyer club form is prefilled from the quiz's budget and store-type answers; the member's buyer profile (類型 / 預算 / 地區) is what admin matches with 頂讓店.

The prototype in the issue fixes the questions, the 5 results, the scoring and the look. **Copy and scoring are taken over verbatim.** The page is rebuilt with the site's own components. The SVG shop illustration is ported as is.

### Decisions taken in this session

- **Signup = the full buyer club signup.** The result page shows the same form as the store page's buyer club popup (稱呼, 類型, 預算, 地區, 電話/LINE, Email, 密碼, terms). It creates a Firebase account through `signup()` exactly as the popup does. The prototype's email-only form is **not** built.
- **No quiz data is stored** — not on new signups, not for existing members. There is no `quizResult` field, no 「把結果存到我的帳號」 button and no admin column. Which result people get is measured in GA4 (`quiz_complete`, `quiz_signup` with `result_type`). This drops the issue's 「後台看得到…結果類型」 acceptance item; the PR says so and the issue author is told.
- **Share images = 6 static PNGs** (intro + 5 results), rendered once and committed under `public/quiz/`.
- **Nav tab 「開店測驗」 after 我要頂出** (issue item 7, pulled into this PR). The phone row scrolls sideways so the seventh tab fits. No home-page entry.

### User stories

- **Visitor from a share link** (`/quiz?r=night`): I first see that 深夜食堂型 card, then 「我也要測」 starts the quiz.
- **Quiz taker:** I answer 10 questions in about 2 minutes, see my result with 開店成分 %, and can share it or copy the share text.
- **Quiz taker who wants matches:** I join the buyer club from the result page. My budget and store type from the quiz are prefilled where they map cleanly, and I land on the 「驗證信箱」 step as in the popup.
- **Existing member:** I see a link to browse 頂讓店 instead of a signup form. A repeat Email gets a login link, not a dead end.
- **Marketing:** GA4 receives `quiz_start`, `quiz_answer`, `quiz_complete`, `quiz_signup` and `quiz_share`. `quiz_signup` can be marked as a key event and imported to Google Ads.

## Behaviour

### Route and views

`/quiz` is a page under `app/(new)/quiz/`, with the standard page shell (`LaunchBanner`, `SiteNav activeLink="開店測驗"`, `SiteFooter`). One client component switches between four views. The URL only changes through `?r=`:

| View           | Shown when                                                                              | Contents                                                                                                                                                                                                    |
| -------------- | --------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `intro`        | `/quiz` with no valid `r`                                                               | Prototype intro: card with the 頂讓中 shop, title, lead, 開始測驗, meta chips, 3 steps                                                                                                                      |
| `question`     | after 開始測驗 / 我也要測                                                               | One question at a time, progress `n / 10`, options as buttons, 上一題. Choosing an option moves to the next question                                                                                        |
| `result`       | after question 10, or on reload / return from login when a saved own result matches `r` | Card, name, tag, description, fit chips, 開店成分 % bars, 優勢 / 地雷 / 接店前先問, share, **buyer club block**, 重新測驗                                                                                   |
| `sharedResult` | `/quiz?r=<type>` with a valid type and no saved own result for that type                | Card, name, tag, description and fit chips of that type. **No** % bars and no signup. CTA 「我也要測 →」 → `question` view. Copy: 「朋友測出來是 X，你呢？」 (new line, the only copy not in the prototype) |

- An invalid `r` (`/quiz?r=foo`) falls back to `intro`.
- On reaching `result`, the URL is replaced (no new history entry) with `/quiz?r=<type>`. The own result is kept in `sessionStorage` (`quizLastResult`: answers only, scores are recomputed). Reload, and return from `/login`, then show `result` again instead of `sharedResult`.
- 重新測驗 clears the saved result and goes to `intro` (`/quiz`).

### Scoring (from the issue, unchanged)

- 10 questions. Each option maps to 0–2 types, and each type gets +1.
- Questions 7, 8 and 9 also record `budget`, `store_type` and `region` (the option's label). Question 9 (region) scores nothing.
- The winner is the highest score. Ties go by `night > slow > cash > craft > scale`.
- 開店成分 % for each type = `Math.round(score / total × 100)`, as in the prototype. Total 0 is treated as 1. The % may not add up to 100. Kept as in the prototype.

### Buyer club block on the result page

The buyer club form is **extracted** from `BuyerClubPopup.tsx` into a shared `BuyerClubForm` (fields, validation, submit, the 驗證信箱 step). The popup keeps its modal, aside, FAB and auto-open logic and renders `BuyerClubForm` inside. There is no visible change on store pages.

On `/quiz`, `BuyerClubForm` gets:

- **Heading copy** from the prototype: `符合「{name}」的店，一上架就通知你` plus its lede with the quiz's budget and region. The submit label is 「免費加入買家俱樂部 →」 (new copy; the popup's 「…並查看聯絡方式」 does not fit here).
- **`source: "quiz_shop_type"`**: GA4 `sign_up` `entry_point` and the verification email's source. `fromBuyerClub: true`.
- **`redirectPath: /quiz?r=<type>`**: the verification link brings the member back to their result.
- **Prefill** from the quiz. The visitor can change it. Only exact mappings are prefilled; anything else stays empty for the visitor to pick:

  | Quiz answer                      | Prefill                         |
  | -------------------------------- | ------------------------------- |
  | 店型 餐飲 / 飲品 / 烘焙甜點      | 類型 = 餐飲 (`RESTAURANT`)      |
  | 店型 零售或服務                  | — (spans 百貨 / 其他)           |
  | 預算 50 萬以下                   | 預算 = 低於 50萬 (`0-50`)       |
  | 預算 300 萬以上                  | 預算 = 高於 200萬 (`200-`)      |
  | 預算 50 到 150 萬, 150 到 300 萬 | — (each spans two ranges)       |
  | 地區 (any)                       | — (a region spans several 縣市) |

- **Nothing else is written.** The user doc is exactly what the popup writes today; `signup()` is unchanged apart from being called with the quiz's `source` and `redirectPath`. The issue's payload (`result_type`, `scores`, `answers`, …) is **not** stored.

**Signed-in visitor** (any member): no form and nothing is saved. The block shows 「看符合你的頂讓店 →」, a link to `/store-list` (prefilled with `category` / `amountMin` / `amountMax` when the quiz answers map exactly, per the table above).

**Repeat Email** (signed out, `auth/email-already-in-use`): the form shows the existing 「此電子信箱已被註冊」 plus a 登入 link to `/login?redirect=<encoded /quiz?r=type>`. The saved `sessionStorage` result brings the member back to their `result` view, now with the signed-in link above. No error is logged or thrown beyond that message.

### Nav tab

`navLinks` in `app/(new)/_components/SiteNav.tsx` gets `{ label: "開店測驗", href: "/quiz" }` after 我要頂出, so the order is 我要找店 · 數位資產 · 我要頂出 · **開店測驗** · 頂讓指南 · 部落格 · 常見問題. The label is 4 characters like the other tabs; the issue's full name 「開店人格測驗」 stays the page title.

- **Desktop row (≥ lg)**: unchanged layout, one more link. It must still fit beside the logo and the auth buttons at 1024 px; if it doesn't, the row's gap shrinks below xl rather than wrapping.
- **Phone / tablet row (< lg)**: seven links don't fit at 375 px (six already fill it). The row becomes a sideways-scrolling strip: no wrapping, no visible scrollbar, links start at the left with a fixed gap instead of `justify-between`. The page itself never scrolls sideways. On load, the active tab is scrolled into view, so on `/quiz` 開店測驗 is visible.
- This changes the nav on every page, so the PR's before/after screenshots include the nav at 375 px and 1024 px on one existing page.

### Share

- 「分享結果」 calls `navigator.share({ title, text, url })` where available (mobile). Otherwise it copies the prototype's share text with the full URL `https://bezold.com.tw/quiz?r=<type>` (built from `NEXT_PUBLIC_APP_URL`) to the clipboard and shows 「已複製，貼到 Threads 或 LINE 吧。」.
- A share the visitor cancels (`AbortError`) sends no event.

### Share metadata (OG)

`generateMetadata({ searchParams })` in `app/(new)/quiz/page.tsx`:

| URL                 | `og:title` / `<title>`               | `og:image`            |
| ------------------- | ------------------------------------ | --------------------- |
| `/quiz`             | 你適合接哪種店？開店人格測驗｜Bezold | `/quiz/og.png`        |
| `/quiz?r=<type>`    | 我是「{name}」老闆｜你適合接哪種店？ | `/quiz/og-<type>.png` |
| `/quiz?r=<invalid>` | as `/quiz`                           | `/quiz/og.png`        |

- Description = that result's `tag` (or the intro lead). Canonical is always `/quiz`, so search engines index one page.
- Images: 1200×630 PNG, under 300 KB each (LINE / WhatsApp limit), rendered from the result card (shop illustration + 「我是「X」老闆」 + tag + BEZOLD.COM.TW).
- They are made once by `scripts/quiz-og/` (an HTML template using the same palettes and copy, screenshotted with agent-browser). The PNGs are committed and the script is kept for re-rendering after copy changes.

### Analytics (GA4)

Five events. The issue's 「6 個追蹤事件」 is read as a typo for these five (decided 2026-12-13).

All events go through `trackEvent()`. **No parameter is named `source`** (see `docs/analytics-events.md`).

| Event           | When                                                                         | Parameters                                                                           |
| --------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `quiz_start`    | 開始測驗 or 我也要測 clicked                                                 | `entry_point`: `intro` \| `shared_result`, `shared_type` (only from a shared result) |
| `quiz_answer`   | An option is chosen (each question, including a changed answer after 上一題) | `question_number` (1–10)                                                             |
| `quiz_complete` | Question 10 answered                                                         | `result_type`                                                                        |
| `quiz_signup`   | Account created from the quiz form                                           | `result_type`                                                                        |
| `quiz_share`    | Native share completed or text copied                                        | `result_type`, `method`: `native` \| `copy`                                          |

`sign_up` (`entry_point: quiz_shop_type`) and `verification_email_sent` also fire from `signup()` as today.

**Google Ads**: the site has no Ads tag; Ads imports conversions from GA4 key events (see `docs/analytics-events.md`). After deploy, marketing marks `quiz_signup` as a key event in GA4 and imports it in Ads. This is a console step for the user and is listed in the PR. `result_type`, `question_number`, `method`, `shared_type` need registering as event-scoped custom dimensions.

### Admin

No change. Quiz signups appear in `/admin/buyer-profiles` like any buyer club member (類型 / 地區 / 預算 from the form, 來源 = 買家俱樂部). They cannot be told apart from popup signups there; GA4 `sign_up` with `entry_point: quiz_shop_type` counts them.

## Tech Stack

Next.js 14 App Router · TypeScript · CSS Modules (paint) + Tailwind (layout) · Jotai not needed · Firebase client SDK (Auth, Firestore) · existing `signup()`, `trackEvent()`, `Dropdown`, `FormField`, `Button`/`Pill` primitives. **No new dependencies.**

## Commands

```bash
nvm use
npm run dev                 # http://localhost:3000/quiz
npm run test:unit           # tests/unit/quiz.test.ts among others
npx eslint --no-eslintrc -c .eslintrc.json "app/(new)/quiz" utils constant lib types   # lint inside a worktree
npx prettier --write <changed files>
npm run build
```

## Project Structure

```
app/(new)/quiz/
  page.tsx                         → server: generateMetadata (OG per ?r=), page shell
  _components/
    QuizApp/index.tsx              → client: view state machine, sessionStorage, events
    QuizApp/QuizApp.module.css
    QuizIntro.tsx (+ .module.css)
    QuizQuestion.tsx (+ .module.css)
    QuizResult.tsx (+ .module.css) → own result: bars, 優勢/地雷/問, share, buyer club block
    QuizSharedResult.tsx (+ .module.css)
    QuizCard.tsx (+ .module.css)   → the 「NO. 01 / 我是 X 老闆」 card around the illustration
    ShopIllustration.tsx           → ported SVG (shopG/draw) as JSX, palette props
    QuizBuyerClub.tsx              → signed-in /store-list link / BuyerClubForm wrapper
app/(new)/_components/SiteNav.tsx  → 開店測驗 tab; scrollable phone row
app/(new)/_components/BuyerClubForm/
  index.tsx, BuyerClubForm.module.css   → extracted from BuyerClubPopup (form + VerifyStep)
app/(new)/store/[storeId]/_components/BuyerClubPopup.tsx → renders BuyerClubForm
constant/quiz.ts                   → QUESTIONS, RESULTS (verbatim copy), TYPE_ORDER, palettes
utils/quiz.ts                      → scoreAnswers, pickWinner, percentages, parseResultType,
                                     answerLabel, toBuyerPrefill, toStoreListParams (pure)
public/quiz/og.png, og-night.png, og-slow.png, og-cash.png, og-craft.png, og-scale.png
scripts/quiz-og/                   → OG template + render instructions
tests/unit/quiz.test.ts
docs/analytics-events.md           → quiz events, key event / Ads import note
```

`constant/quiz.ts` and `utils/quiz.ts` use relative imports so `node --test` can load them.

## Code Style

Follows CLAUDE.md: CSS Modules for paint and Tailwind for layout, never both on one element; `cn()` for conditional classes; tokens from `app/(new)/layout.module.css` (`--ink`, `--paper`, `--paper-2`, `--accent`, `--accent-2`, `--accent-3`, `--muted`, `--hand`, `--display`, `--mono`); readable names (`answerIndex`, never `v`); sub-components at the bottom of the parent file; prettier on every changed file.

```ts
// utils/quiz.ts
import { QUESTIONS, TYPE_ORDER, type QuizType } from "../constant/quiz.ts";

// * each option adds +1 to 0–2 types; question 9 (region) adds nothing
export function scoreAnswers(answers: number[]): Record<QuizType, number> {
  const scores = Object.fromEntries(
    TYPE_ORDER.map((type) => [type, 0]),
  ) as Record<QuizType, number>;
  answers.forEach((optionIndex, questionIndex) => {
    const option = QUESTIONS[questionIndex]?.options[optionIndex];
    option?.types.forEach((type) => (scores[type] += 1));
  });
  return scores;
}

// * ties go to the earlier type in TYPE_ORDER (night > slow > cash > craft > scale)
export function pickWinner(scores: Record<QuizType, number>): QuizType {
  return TYPE_ORDER.reduce((best, type) =>
    scores[type] > scores[best] ? type : best,
  );
}
```

## Testing Strategy

- **Unit (`tests/unit/quiz.test.ts`, `node --test`)**: scoring (+1 per mapped type, question 9 adds nothing), every tie order, percentages incl. total 0, `parseResultType` (valid, invalid, array, missing), `toBuyerPrefill` and `toStoreListParams` for every 店型 and 預算 option. Also a guard that `constant/quiz.ts` has 10 questions, every type is reachable, and each type has a palette and copy.
- **Rules**: none. The quiz adds no new client read or write; the signup payload is the popup's.
- **Manual, in the browser** (`npm run dev`, dev collections):
  - Full run to each of the 5 results (answer sets listed in the PR).
  - Signup from the result page lands on 驗證信箱, the user doc has `fromBuyerClub: true` + `buyerProfile`, and the member shows in `/admin/buyer-profiles`.
  - Repeat Email → login link → back on `result` with the `/store-list` link.
  - Shared link view and 我也要測.
  - 375 px with no horizontal scroll (`document.documentElement.scrollWidth <= 375`).
  - Nav: at 375 px the phone row scrolls to 常見問題 and 開店測驗 is in view on `/quiz`; at 768 px the row scrolls or fits; at 1024 px and 1440 px the desktop row fits on one line beside the auth buttons, signed in and signed out.
  - Store page popup unchanged (signup still works).
  - GA4 DebugView shows all 5 quiz events with their parameters.
- **OG**: `curl -s localhost:3000/quiz?r=<type> | grep og:` for all 6 variants. After deploy, check each link in a LINE/Threads preview (or Facebook Sharing Debugger).
- **PR**: before/after screenshots per CLAUDE.md (new page: "after" only, desktop + 375 px; nav before/after at 375 px and 1024 px; store page popup before/after to show no change).

## Boundaries

- **Always**: take question, result and scoring copy verbatim from the issue's prototype; keep the popup's behaviour and look unchanged while extracting `BuyerClubForm`; route quiz signups through `signup()`; send only the uid to GA4, never email, phone or name; prettier + lint + unit tests before each commit; wait for the user's review before committing.
- **Ask first**: any copy change beyond the new lines listed above (shared-result line, submit label, signed-in link); adding a home-page entry or any nav change beyond the 開店測驗 tab and the scrollable phone row; adding dependencies (e.g. a satori/`next/og` CJK font); changing `firestore.rules`; changing what the admin list queries.
- **Never**: store quiz answers or results in Firestore (decided: not needed); write to the user doc from a public API route without auth; put quiz data in a parameter named `source` on a GA4 event; edit rules or indexes in the Firebase console; commit OG capture scratch files beyond the 6 final PNGs; push or open the PR without the user's go-ahead.

## Success Criteria

- [x] `/quiz` shows the intro; 10 questions lead to the result the issue's scoring gives (unit-tested, and verified in the browser for all 5 types).
- [x] `/quiz?r=<type>` shows that type's shared card and 我也要測 starts the quiz; invalid `r` shows the intro.
- [x] At 375 px, every view has no horizontal scroll.
- [ ] Signing up from the result page creates a buyer club member (`fromBuyerClub: true`, `buyerProfile`), sends the verification email linking back to `/quiz?r=<type>`, and the member shows in `/admin/buyer-profiles`. _(built; the live check needs the user's OK: it creates a real Firebase Auth account and sends a real Brevo email)_
- [ ] A repeat Email shows 「此電子信箱已被註冊」 with a login link that returns to the result. _(built; same live check as above)_
- [x] Each of the 6 URLs serves the right `og:title`, `og:description` and `og:image` (1200×630, < 300 KB).
- [ ] `quiz_start`, `quiz_answer`, `quiz_complete`, `quiz_signup`, `quiz_share` appear in GA4 DebugView with the parameters above; `sign_up` carries `entry_point: quiz_shop_type`. _(checked locally in `dataLayer` for quiz_start / quiz_answer / quiz_complete / quiz_share; quiz_signup and sign_up need the live signup; DebugView after deploy)_
- [ ] Store page buyer club popup behaves and looks as before. _(behaviour checked; the visual comparison with main comes with the PR's before/after screenshots)_
- [x] The logo is the site's existing one (the page uses `SiteNav`).
- [x] The nav shows 開店測驗 after 我要頂出 on every page, highlighted on `/quiz`; at 375 px the phone row scrolls sideways without the page scrolling, and at 1024 px the desktop row stays on one line.
- [x] `npm run test:unit`, lint and `npm run build` pass.

## Open Questions

None. Resolved 2026-12-13: nav tab 開店測驗 after 我要頂出 with a sideways-scrolling phone row; no quiz data stored; five events (the issue's 「6」 is a typo); the three new lines (「朋友測出來是 X，你呢？」, 「免費加入買家俱樂部 →」, 「看符合你的頂讓店 →」) are used as written.
