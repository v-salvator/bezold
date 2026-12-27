# Implementation Plan: 數位資產頂讓收費方式比照一般頂讓

Spec: [`SPEC.md`](../SPEC.md) · Tasks: [`tasks/todo.md`](todo.md)

## Overview

Buyers stop paying the 解鎖費. A verified 買家俱樂部 member sees a digital asset's contact details and asset link on the page, through the same gate normal 頂讓 uses. The inquiry flow is deleted and the copy corrected. Seller payment does not change.

Eight tasks, one PR on `claude/digital-asset-transfer-pricing-0a6be3`, which is level with `origin/main`.

## Architecture Decisions

- **Extend the contact route, don't add one.** `GET /api/stores/[storeId]/contact` stays the only read path. It gains `assetUrl`, so one request serves the whole block and one gate protects it.
- **What a member may read is a pure function.** `utils/storeContact.ts` decides by listing type and status and returns exactly five keys. The unit test then proves screenshots cannot leak. It uses relative runtime imports only, because `node --test` cannot resolve `@/`.
- **Reuse the existing gate components.** `DigitalHolderCard` renders `SellerContactLines` and `SellerContactCta`. Locked, unverified, loading and error states and their analytics come with them. The asset link button is the only addition, shown when `assetUrl` is non-empty, so physical stores never show it.
- **`omitSellerContact()` is untouched.** Public payloads keep dropping name, photos, link and contact.
- **Preselect by page, not by source.** The popup preselects 數位資產 when `isDigital` and the visitor opened it from a lock. The `digital_inquiry` source can then go.
- **Delete from the outside in.** The button goes first, then the admin screens, then the shared modules, so every commit builds.

## Dependency Graph

```
T1 memberContact() + contact route
 └─ T2 digital page shows the contact block
     └─ T3 popup copy + preselect, InquiryCta deleted
         ├─ T4 admin 詢問 page, APIs, badge deleted
         │   └─ T5 buyer inquiry API + shared modules deleted
         ├─ T6 seller copy (/sell form and pay step)
         └─ T7 buyer copy + FAQ, terms, privacy
              T4–T7 ─→ T8 analytics docs, final sweep, PR prep
```

T6 and T7 do not depend on T4 or T5. They run in sequence here because it is one small PR.

## Phases

| Phase                 | Tasks | Result                                    |
| --------------------- | ----- | ----------------------------------------- |
| 1. Free member access | T1–T3 | The new buyer flow works end to end       |
| 2. Remove inquiries   | T4–T5 | No inquiry code left                      |
| 3. Copy and docs      | T6–T8 | Every page tells the same story; PR ready |

## Risks and Mitigations

| Risk                                                    | Impact | Mitigation                                                                                 |
| ------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------ |
| Contact or asset link leaks to non-members              | High   | `omitSellerContact()` untouched; T1 tests; signed-out HTML and API checked at checkpoint 1 |
| Screenshots leak through the contact route              | High   | T1 test pins the exact key set                                                             |
| Unsafe `assetUrl` (`javascript:`) becomes a link        | High   | Only `http(s)` is returned; tested                                                         |
| Normal 頂讓 page regresses, since the gate is shared    | Medium | Check a physical page and `/store-example` in T2                                           |
| The holder card's layout does not fit the contact block | Medium | T2 checks desktop and 375 px, locked and unlocked                                          |
| Seller form still promises paid-only access             | Medium | T6 ships in the same PR; the T8 grep must find nothing                                     |
| Dev server points at prod data                          | High   | Confirm `NEXT_PUBLIC_ENV_VERSION=dev` before starting it                                   |

## Needs the user

- Sign in in the browser for the member and unverified checks, and do the signed-out sign-up check.
- Review the new /terms and /privacy wording.

## Open Questions

None.
