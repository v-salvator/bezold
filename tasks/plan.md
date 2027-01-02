# Implementation Plan: 新增行業分類「美業」

Spec: [`SPEC.md`](../SPEC.md) · Tasks: [`tasks/todo.md`](todo.md)

## Overview

Add 美業 (`BEAUTY`) as a store category everywhere a category is shown, chosen or matched. Fix the city filter that a sixth category would make worse, give 美業 its own quiz answer, and provide a reviewed script to move existing beauty stores.

Five tasks, one PR on `claude/agent-skills-new-category-caa846`, which is level with `origin/main`.

## Architecture Decisions

- **Fix the city filter before adding the category.** With six categories, choosing 6 cities fails. Doing the fix first means no commit makes `/store-list` worse.
- **Filter in memory only when needed.** Up to 30 city × category combinations, the query stays as it is today. Above that, the city is left out of the query and filtered where status and digital assets already are, before images are signed. No new index.
- **The limit is decided in a pure helper** (`utils/storeQuery.ts`), because `firebase/serverUtils/store.ts` cannot load in `node --test`.
- **Category and home tile ship together.** The tile's link only works once the key exists, and the key without the tile leaves the home page incomplete.
- **The new quiz answer goes last.** Answers are saved by position, so adding it earlier would change the meaning of a quiz in progress.
- **The script never decides by itself.** Keywords only suggest; writes need explicit ids.

## Dependency Graph

```
T1 city filter fix
 └─ T2 BEAUTY key + label + home tile
     ├─ T3 quiz answer
     └─ T4 move script
          T3, T4 ─→ T5 full check and PR prep
```

T3 and T4 are independent of each other, but run in order on one branch.

## Risks and Mitigations

| Risk                                                    | Impact | Mitigation                                                                                            |
| ------------------------------------------------------- | ------ | ----------------------------------------------------------------------------------------------------- |
| In-memory city filter returns different stores or order | High   | T1 compares both ways on `mockStore` for the same cities, with and without a tag and a price range    |
| A store is moved to 美業 by mistake                     | High   | Ids are required; the previous category is printed so it can be undone                                |
| The script runs on prod before the deploy               | Medium | Those stores would vanish from the live unfiltered list. The order is in the script header and the PR |
| Six tiles do not fit a small phone                      | Medium | T2 checks 320, 375 and 1280px                                                                         |
| A seller's 美業 listing is refused by the rules         | Low    | The rules check field names, not category values; T2 adds a test                                      |

## Test data

Browser checks use dev data (`mockStore`), reading only. The one write is in T4: a single `mockStore` store is moved and then put back. Nothing reads or writes prod.

## Open Questions

None.
