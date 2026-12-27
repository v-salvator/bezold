# Implementation Plan: 加速包店家跑馬燈

Spec: [`SPEC.md`](../SPEC.md) · Tasks: [`tasks/todo.md`](todo.md) · Look: option C2 in `marquee-preview.html` (local only, never committed)

## Overview

Stores that paid for a 頂讓加速包 scroll in a row under the menu on `/`, `/store-list` and `/digital-assets`. Bundle stores appear by themselves for 30 days. For Google Form orders an admin picks the plan, and the store shows for 7 days (基礎) or 30 days (熱門, 急售).

Eight tasks, one PR on `claude/accelerator-marquee-ui-463f7f`, which is level with `origin/main`.

## Architecture Decisions

- **One pure module decides who shows.** `utils/marquee.ts` takes a store and `now` and returns the period and state. The public row and the admin drawer both use it, so they cannot disagree. Bundle dates come from the existing `accelerationWindow`.
- **Close the leak before adding the field.** `omitSellerContact()` leaves `acceleration` in public payloads today. It is fixed first, so `marquee` is never public, not even between commits.
- **Make that fix testable.** `utils/store.ts` uses `@/` imports, which `node --test` cannot load. `omitSellerContact` moves to `utils/storeContact.ts`, beside `memberContact`, and `utils/store.ts` re-exports it so no caller changes.
- **Cache the items, not the order.** The two queries are cached for 60 seconds as plain `MarqueeItem`s. The starting point is worked out at render time from the current minute.
- **A failed query hides the row.** The loader catches and logs the error and returns `[]`, outside the cache, so an error is not kept for 60 seconds.
- **Still first, moving second.** The server renders a finished, correct row. The client part then measures it and adds motion. Without JavaScript the row still works, and nothing jumps.
- **Days live with the plans.** `marqueeDays` in `ACCELERATION_PLANS` (7 / 30 / 30) drives the period, the admin choices and the 「跑馬燈曝光 N 天」 text.
- **Admin writes use the browser SDK**, like 免付款 and status changes. The rules already allow it, so there is no new API route and no rules deploy.

## Dependency Graph

```
T1 public payload fix + rules tests
 └─ T2 period helpers + marquee field + marqueeDays
     ├─ T3 still row on the home page (query → cache → UI)
     │   └─ T4 motion, pause, reduced motion
     │       └─ T5 the other two pages + analytics
     ├─ T6 admin switch
     └─ T7 seller copy
          T5, T6, T7 ─→ T8 full check and PR prep
```

T6 and T7 depend only on T2. They still run in order, because this is one branch and one session.

## Risks and Mitigations

| Risk                                                                          | Impact | Mitigation                                                                                         |
| ----------------------------------------------------------------------------- | ------ | -------------------------------------------------------------------------------------------------- |
| Payment id or seller contact reaches the browser                              | High   | T1 first; the client only gets four named fields; T3 and T8 search the HTML and the API response   |
| A sold or unapproved listing still shows                                      | High   | Status is checked in the pure helper, with a test for every status                                 |
| A raw Firestore Timestamp is passed to a client component and breaks the page | Medium | T2 converts `marquee.startedAt` in both mappers; T6 opens the admin pages with a switched-on store |
| Home page gets slower                                                         | Medium | Two small queries, cached, no images; run alongside the existing queries                           |
| The loop jumps, or stops when fonts load late or the window is resized        | Medium | Measure again with `ResizeObserver`; check the loop point in the browser                           |
| 「跑馬燈曝光」 pushes the plan cards or the pay step out of line              | Low    | T7 checks 375px and desktop                                                                        |
| Bundle query grows as more bundles sell                                       | Low    | Small today. Later it can be limited by date                                                       |

## Test data

Dev uses the `mock*` collections. T3 needs a few approved mock stores with a bundle record. I will list the exact stores and ask before writing to the shared mock data, and restore them at the end. Nothing touches prod data.

## Open Questions

None.
