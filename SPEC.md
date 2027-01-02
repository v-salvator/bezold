# Spec: 新增行業分類「美業」

Status: **approved** (2027-01-02).

The previous spec (加速包店家跑馬燈) has shipped (#149, #150); it lives in git history.

## Objective

Physical stores can be listed, browsed and matched under a new category, 美業. Today beauty stores have no category of their own, so buyers cannot filter for them.

### User stories

- **Seller:** I pick 美業 when I list my salon, and it shows on my listing.
- **Buyer:** I can browse 美業 from the home page, filter by it in `/store-list`, and choose it in the 買家俱樂部.
- **Quiz taker:** if I say I want a 美業 store, the stores and the form I see next are already set to 美業.
- **Admin:** I can set 美業 on any store, and I can move the existing beauty stores after checking each one.

### Decisions (confirmed 2027-01-02)

| Question          | Decision                                                                                              |
| ----------------- | ----------------------------------------------------------------------------------------------------- |
| What counts       | 美髮, 美甲, 美睫, 美容／護膚, SPA, 霧眉紋繡. Not 寵物美容, 按摩／養生館 or 刺青: they stay in 其他.   |
| Existing listings | A script lists likely matches without writing. The user confirms the ids, then it changes only those. |
| Home page         | Six tiles in one row, on desktop and phones.                                                          |
| Quiz              | 美業 becomes its own answer.                                                                          |

### Assumptions (correct me if wrong)

1. The stored key is `BEAUTY` and the label is 美業. The key cannot be renamed cheaply once listings use it.
2. Order everywhere: 餐飲, 服飾, **美業**, 工廠, 百貨, 其他.
3. The sell form shows only 「美業」, with no hint about what it covers.
4. Digital assets are not affected; they have no store category.
5. Members who joined the 買家俱樂部 under 其他 keep that choice. When a beauty store moves from 其他 to 美業 they stop counting as matched buyers for it, and the 美業 count starts near zero.

## Behaviour

### Where 美業 appears

Adding it to `STORE_CATEGORY` and `STORE_CATEGORIES` is enough for these, which read the list:

- `/sell`, `/my-listings` (card and edit form), the pay step
- Home search form, `/store-list` search bar and `?category=BEAUTY`
- 買家俱樂部 form, and buyer matching
- Store page title and description, e.g. 「臺北市內湖區美業店面頂讓」
- Admin create, edit, list, drawer, analytics and buyer profiles

These need their own change:

| Where                              | Change                                                                      |
| ---------------------------------- | --------------------------------------------------------------------------- |
| `app/(new)/_components/Categories` | A sixth tile, 「美」, linking to `/store-list?category=BEAUTY`; six columns |
| `components/refactored/Category`   | Phone icon size, only if six do not fit at 320px                            |
| `constant/quiz.ts`                 | See Quiz                                                                    |
| `firebase/serverUtils/store.ts`    | See City filter                                                             |

Neighbouring tiles must not share a colour.

### City filter (must ship with the category)

With no category chosen, `/store-list` asks Firestore for every category (`in`), combined with every chosen city. Firestore rejects more than 30 combinations. Tested against `mockStore` on 2027-01-02:

| Cities chosen | 5 categories (today) | 6 categories |
| ------------- | -------------------- | ------------ |
| 5             | Works                | Works        |
| 6             | Works                | **Fails**    |
| 7             | **Fails already**    | **Fails**    |

So choosing 7 or more cities is already broken, and a sixth category would lower the limit to 5 cities.

**Fix:** when cities × categories is over 30, leave the city out of the Firestore query and filter it in memory. This uses an index that already exists and reads no more than the unfiltered page does. Results and order are the same either way. Any number of cities, up to all of them, then works.

The decision is a small pure helper, so unit tests can pin it.

### Quiz

The question 「如果現在就能接一間，你最想接？」:

| Answer                                        | Types       | Prefills |
| --------------------------------------------- | ----------- | -------- |
| 零售或服務：選物、門市 (was 選物、美業、門市) | slow, scale | Nothing  |
| 美業：美髮、美甲、美容 (new, last)            | slow, scale | `BEAUTY` |

- The new answer scores the same as the one it came from, so nobody's result changes.
- It goes last, because answers are saved by position: a quiz in progress at release keeps its meaning.

### Moving existing stores

`scripts/recategorize-beauty.mjs`, in the style of `backfill-listing-fee.mjs`:

- **Default: dry run.** Lists physical stores that are not already `BEAUTY` and whose name or description contains a beauty keyword: id, status, current category, name and the matched word. Stores that also mention 寵物, 按摩 or 刺青 are flagged, not hidden.
- **Write:** only with `--apply --ids=<id,id,…>`. `--apply` without ids stops with an error; a keyword match alone never changes a store.
- It changes `category` only. `updateTime` is left alone, since the seller did not edit the listing.
- It prints each store's previous category, so a change can be undone.
- `mockStore` by default; `prodStore` needs `--prod`. Claude does not run it on prod; the user does.
- Run it after the deploy. Before that, the live site does not know `BEAUTY` and would leave those stores out of `/store-list`.

## Tech Stack

Next.js 14 App Router, TypeScript, CSS Modules + Tailwind, Ant Design (admin), Firebase. No new dependency, index, rule, environment variable or Firestore field.

## Commands

```bash
nvm use
npm run dev
npm run test:unit
npm run test:rules   # emulators, Java 21
npx eslint --no-eslintrc -c .eslintrc.json <changed files>   # lint inside a worktree
npx prettier --write <changed files>
npm run build

node --env-file=.env.development scripts/recategorize-beauty.mjs                          # dry run, mockStore
node --env-file=.env.development scripts/recategorize-beauty.mjs --apply --ids=<id,id>
```

## Project Structure

```
types/StoreCategory.ts                 → BEAUTY key
constant/storeType.ts                  → label and order
constant/quiz.ts                       → split answer and its mapping
app/(new)/_components/Categories.tsx   → sixth tile
firebase/serverUtils/store.ts          → city filter fallback
utils/storeQuery.ts                    → new: pure helper for the 30 limit
scripts/recategorize-beauty.mjs        → new: one-off move
tests/unit/                            → storeQuery (new), quiz, buyerMatch
tests/rules/stores.test.ts             → seller creates a 美業 listing
```

## Code Style

Readable names, `// *` comments that say why, and relative imports in files that unit tests load:

```ts
// * Firestore allows 30 combinations of `in` values per query
const MAX_DISJUNCTIONS = 30;

export const shouldFilterCityInMemory = (
  cityCount: number,
  categoryCount: number,
) => cityCount * categoryCount > MAX_DISJUNCTIONS;
```

CSS Modules for paint, Tailwind for layout, never both on one element.

## Testing Strategy

- **Unit (`node --test`):** the city helper at 5, 6 and 22 cities, with one category and with all; the quiz answer maps to `BEAUTY` and `category=BEAUTY`; the old answer still maps to nothing; a 美業 buyer matches a 美業 store and not a 其他 one.
- **Rules:** a seller can create a listing with `category: "BEAUTY"`.
- **Browser, dev data:** home tiles at 320, 375 and 1280px; `/store-list` with 6, 7 and all cities; `?category=BEAUTY`; the sell, buyer-club and quiz flows.
- **Script:** dry run, then `--apply` with one id on `mockStore`, then put it back.

## Boundaries

- **Always:** use `STORE_CATEGORY.BEAUTY`, never the bare string, in app code; run prettier and the unit tests; put before/after screenshots in the PR.
- **Ask first:** commits, the PR, any change to the category order or the key, any other category.
- **Never:** write to `prodStore`; change a store the user did not confirm by id; edit `main` directly; deploy with `--force`.

## Success Criteria

1. 美業 can be chosen on `/sell`, `/my-listings` edit, the home search form, `/store-list`, the 買家俱樂部 and both admin forms.
2. `/store-list?category=BEAUTY` shows only 美業 stores, and the search bar shows 美業 as selected.
3. An unfiltered `/store-list` includes 美業 stores.
4. `/store-list` with 6, 7 and every city, and no category, loads the right stores.
5. Six home tiles fit one row at 320px and wider, with no wrapping or sideways scroll.
6. Choosing 美業 in the quiz prefills 美業; quiz results are otherwise the same as before.
7. The script's dry run writes nothing, and a write touches only the listed ids.
8. Unit tests, rules tests, lint and build pass.

## Release

1. Merge and deploy.
2. The user runs the script's dry run on prod, picks the ids, then runs it with `--apply`.
3. Check `/store-list?category=BEAUTY` on the live site.

## Open Questions

None.
