# Tasks: 新增行業分類「美業」

Spec: [`SPEC.md`](../SPEC.md) · Plan: [`tasks/plan.md`](plan.md)

Every task ends with `npx prettier --write` on the changed files, then:

```bash
npm run test:unit
npx eslint --no-eslintrc -c .eslintrc.json --ext .ts,.tsx app components constant types utils hooks lib firebase atoms
npm run build
```

Nothing is pushed until the user has reviewed. Before any dev-server check, confirm `.env.development` has `NEXT_PUBLIC_ENV_VERSION="dev"`.

---

## Phase 1: The category

### Task 1: `/store-list` works with any number of cities

**Description:** Add a pure helper for Firestore's limit of 30 combinations. When cities × categories is over it, `queryStores` leaves the city out of the query and filters it in memory.

**Acceptance criteria:**

- [x] 7 cities and all cities, with no category, load instead of failing
- [x] Stores and order are the same as the Firestore filter gives, including with a tag or a price range
- [x] One chosen category, or few cities, still uses the current query

**Verification:**

- [x] `tests/unit/storeQuery.test.ts` fails first, then passes: 5, 6, 7 and 22 cities, with 1, 5 and 6 categories
- [x] Browser: `/store-list` with 7 and all cities on dev data

**Dependencies:** None · **Scope:** S
**Files:** `utils/storeQuery.ts`, `firebase/serverUtils/store.ts`, `tests/unit/storeQuery.test.ts`

### Task 2: 美業 can be listed, browsed and matched

**Description:** Add `BEAUTY` and its label after 服飾, and the sixth home tile. Everything that reads `STORE_CATEGORIES` picks it up.

**Acceptance criteria:**

- [x] 美業 can be chosen on `/sell`, the `/my-listings` edit form, the home search form, `/store-list`, the 買家俱樂部 and both admin forms
- [x] `/store-list?category=BEAUTY` loads with 美業 selected, and an unfiltered list includes 美業 stores
- [x] Six home tiles fit one row at 320px and wider, and no two neighbours share a colour

**Verification:**

- [x] Unit: a 美業 buyer matches a 美業 store and not a 其他 one
- [x] `npm run test:rules`: a seller can create a `BEAUTY` listing, with no change to `firestore.rules`
- [x] Browser: the home tiles at 320, 375 and 1280px, and the forms above that open without signing in

**Dependencies:** Task 1 · **Scope:** M
**Files:** `types/StoreCategory.ts`, `constant/storeType.ts`, `app/(new)/_components/Categories.tsx`, `components/refactored/Category.module.css` (only if needed), `tests/unit/buyerMatch.test.ts`, `tests/rules/stores.test.ts`

### Checkpoint: the category

- [x] Unit tests, rules tests, lint and build pass
- [x] `/store-list` with 6, 7 and all cities still loads with six categories

---

## Phase 2: Quiz and existing stores

### Task 3: 美業 is its own quiz answer

**Description:** Split 「零售或服務：選物、美業、門市」 into 「零售或服務：選物、門市」 and a new last answer, 「美業：美髮、美甲、美容」, which maps to `BEAUTY`.

**Acceptance criteria:**

- [x] The new answer prefills 美業 in the buyer club form and sends `category=BEAUTY` to `/store-list`
- [x] The retail answer keeps its position and still prefills nothing
- [x] Both answers score `slow` and `scale`, so results do not change

**Verification:**

- [x] `tests/unit/quiz.test.ts` fails first, then passes
- [x] Browser: take the quiz at 375px, pick 美業, and check the five answers fit and the form is prefilled

**Dependencies:** Task 2 · **Scope:** S
**Files:** `constant/quiz.ts`, `tests/unit/quiz.test.ts`

### Task 4: Script to move existing beauty stores

**Description:** `scripts/recategorize-beauty.mjs` lists likely 美業 stores without writing, and with `--apply --ids=` changes only those ids.

**Acceptance criteria:**

- [x] The dry run writes nothing and prints id, status, category, name and matched word, and flags 寵物, 按摩 and 刺青
- [x] `--apply` without ids stops with an error; an unknown id, a digital asset or a store already in 美業 is reported and skipped
- [x] A write changes `category` only, and prints the previous category

**Verification:**

- [x] Dry run on `mockStore`
- [x] Move one `mockStore` store, confirm only `category` changed, then put it back

**Dependencies:** Task 2 · **Scope:** S
**Files:** `scripts/recategorize-beauty.mjs`

---

## Phase 3: Finish

### Task 5: Full check and PR prep

**Description:** Check every success criterion in the spec and prepare the PR.

**Acceptance criteria:**

- [x] All 8 success criteria in `SPEC.md` are checked, and anything that could not be tested is named
- [x] Before/after screenshots of the home tiles and the quiz question, desktop and 375px
- [x] The PR text has the release steps: deploy, dry run on prod, confirm ids, apply

**Verification:**

- [x] Unit tests, rules tests, lint and build pass
- [x] No stray files in `git status`

**Dependencies:** Tasks 1–4 · **Scope:** S

**Not opened in the browser:** `/sell`, the `/my-listings` edit form and the admin pages need a sign-in. They read the same `STORE_CATEGORIES` list as the forms that were checked, and the rules test covers a seller creating a 美業 listing.

### Checkpoint: done

- [ ] User review → push and PR
- [ ] After deploy, the user runs the script on prod
