# Implementation Plan: 開店人格測驗 /quiz (issue #134)

Spec: [`SPEC.md`](../SPEC.md) · Tasks: [`tasks/todo.md`](todo.md)

The previous plan (付費刊登來源追蹤, #136) has shipped; it lives in git history.

## Overview

One PR, built in five phases. Each task leaves the site working, and each phase ends in a checkpoint the user reviews before the next one starts:

1. **Quiz logic**: copy and scoring as pure, unit-tested code.
2. **Quiz page**: `/quiz` with intro, questions, own result and shared result, without signup or share.
3. **Buyer club**: the form moves out of the store page popup into a shared component, then the quiz uses it.
4. **Share**: the share button, plus 6 OG images and metadata per `?r=`.
5. **Nav and docs**: the 開店測驗 tab with a sideways-scrolling phone row, the analytics doc, and a full verification pass.

**Sync first.** This branch is at `85d5027`. `origin/main` is at `50c30ed`, which adds #140 (verify and reset emails through Brevo). That change touches the signup and verification code the buyer club form uses, so the branch is fast-forwarded before any code is written.

## Architecture Decisions

- **Copy and scoring live in plain TypeScript, not in components.** `constant/quiz.ts` holds the prototype's `Q` and `T` verbatim (questions, options with their types, results, palettes). `utils/quiz.ts` holds the pure functions. Both use relative imports so `node --test` covers them. Components only render.
- **One client state machine, `QuizApp`.** It owns the view (`intro` / `question` / `result` / `sharedResult`), the answers and the `sessionStorage` copy. `page.tsx` stays a server component that reads `searchParams.r` for metadata and hands the parsed type to `QuizApp`. The URL changes only through `history.replaceState` to `?r=<type>`, so the router never remounts the page mid-quiz.
- **Own result vs shared result is decided on the client.** The server can't see `sessionStorage`, so the first render for `?r=<type>` is the shared card. After mount, `QuizApp` switches to the own result if the saved answers score to that same type. The flash is avoided by rendering nothing in the result area until that check runs.
- **The illustration is a React SVG component.** The prototype's `shopG()` / `draw()` build SVG strings; they become `ShopIllustration` with a `palette` prop and identical geometry. The OG template reuses the same palettes and copy from `constant/quiz.ts`.
- **`BuyerClubForm` is extracted with callbacks, not state.** The popup keeps everything about being a popup: auto-open, daily cap, FAB, modal, aside copy, and its `keepOpenAfterSignup` guard. The form gets `source`, `redirectPath`, `initialValues`, copy overrides and three callbacks (`onSubmitStart`, `onSignedUp`, `onSubmitFailed`). With those, each host can stop its own auth listener from swapping the view mid-signup. Fields, validation, submit, the error map and `VerifyStep` move into the form unchanged. Its CSS classes move with it, and the popup keeps only its modal and FAB classes.
- **The quiz's signed-in check copies the popup's pattern.** It waits for the first `onAuthStateChanged` before rendering the block, and uses a ref guard so that signing up from the form (which signs the visitor in) keeps showing the 驗證信箱 step instead of jumping to the signed-in link.
- **The store-list link reuses HeroSplit's param logic.** `toStoreListParams()` in `utils/quiz.ts` maps the quiz answers to `category` / `amountMin` / `amountMax` the same way `BuyerForm.buildParams()` maps a budget key. It is unit-tested; HeroSplit is not touched.
- **OG images are static files.** A small HTML template in `scripts/quiz-og/` is rendered at 1200×630 with agent-browser, and the 6 PNGs are committed to `public/quiz/`. No `next/og`, no font bundling, no new dependency.
- **The phone nav row scrolls with Tailwind only.** `overflow-x-auto`, `flex-nowrap`, a fixed gap, hidden scrollbar (`[scrollbar-width:none]` and `[&::-webkit-scrollbar]:hidden`). A small client effect scrolls the active link into view. `SiteNav` stays a server component: the effect lives in a tiny client child.

## Dependency Graph

```
T0 sync with origin/main
 │
 ├── T1 constant/quiz.ts + utils/quiz.ts + unit tests ──────────────┐
 │     │                                                             │
 │     ├── T2 ShopIllustration + QuizCard + /quiz intro             │
 │     │     └── T3 question flow + own result + ?r= + events       │
 │     │           └── T4 shared result view ── Checkpoint B        │
 │     │                                                             │
 ├── T5 extract BuyerClubForm (popup unchanged) ──┐                 │
 │                                                ├── T6 quiz buyer club block ── Checkpoint C
 │                                   T3 ──────────┘                 │
 │                                                                   │
 │                                   T3 ── T7 share button          │
 │                                   T1 ── T8 OG images + metadata ── Checkpoint D
 │
 └── T9 nav tab + scrolling phone row (independent)
                                     all ── T10 docs + full verification ── Checkpoint E
```

Checkpoint A follows T1 (logic only).

## Phases

### Phase 1: Quiz logic

T1 only. Everything the page renders comes from here, so mistakes in copy or scoring are caught by tests before any UI exists.

**Checkpoint A**: unit tests pass, and the user spot-checks the copy in `constant/quiz.ts` against the prototype.

### Phase 2: Quiz page

T2 → T3 → T4, one vertical slice each: a visible intro, then a working quiz to a result, then the shared view. Events `quiz_start`, `quiz_answer` and `quiz_complete` land in T3 with the flow that fires them.

**Checkpoint B**: in the browser, all 5 results are reachable, reload keeps the own result, `?r=` shows the shared card, an invalid `r` shows the intro, 375 px has no sideways scroll. The user compares the look with the prototype.

### Phase 3: Buyer club

T5 is a pure refactor and is verified on its own, on a store page, before T6 builds on it.

**Checkpoint C**: the store page popup looks and behaves as before (open, validate, sign up, 驗證信箱 step). On `/quiz` a signup creates a buyer club member in `mockUser` with `buyerProfile`, the repeat-Email path returns to the result after login, and signed-in members see the `/store-list` link.

### Phase 4: Share

T7 (button) and T8 (images + metadata) are independent of each other.

**Checkpoint D**: share works on mobile emulation and copies on desktop; `curl` shows the right OG tags for all 6 URLs; the user approves the 6 PNGs.

### Phase 5: Nav and docs

T9 can be built at any time; it is last so its screenshots show the finished page. T10 is the full pass against the spec's success criteria.

**Checkpoint E**: every success criterion in `SPEC.md` is checked off, and the user reviews before the PR.

## Risks and Mitigations

| Risk                                                                                                          | Impact | Mitigation                                                                                                                                                      |
| ------------------------------------------------------------------------------------------------------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Extracting the form breaks the popup (it closes on sign-in mid-signup, loses the 驗證信箱 step, wrong source) | High   | T5 is its own task with no quiz code; the popup keeps its `keepOpenAfterSignup` ref and passes callbacks; a full popup signup is run on a store page before T6. |
| `?r=` page shows the shared card, then flips to the own result                                                | Medium | Hold the result area until the client check runs; covered in Checkpoint B.                                                                                      |
| The 7-link desktop row doesn't fit at 1024 px                                                                 | Medium | Measure at 1024 px signed in and out in T9; shrink the gap below `xl` if needed, as the spec allows.                                                            |
| OG PNGs render with fallback fonts or exceed 300 KB                                                           | Medium | Template waits for `document.fonts.ready`; check sizes, and compress (PNG palette) if over.                                                                     |
| Ported SVG drifts from the prototype                                                                          | Low    | Port geometry 1:1 and compare side by side with the prototype served on :4310.                                                                                  |
| Dev signups hit real addresses                                                                                | Low    | Confirm `.env.development` has `NEXT_PUBLIC_ENV_VERSION=dev` before any signup; use a throwaway address.                                                        |

## Parallel vs Sequential

T1, T5 and T9 have no dependencies on each other and touch separate files. In this session they run in order; they could be split out if speed matters. Everything else is sequential through T3.

## Out of scope (from the spec)

Storing quiz data anywhere; a home-page entry; changes to `firestore.rules` or the admin list; new dependencies.
