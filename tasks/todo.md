# Tasks: 數位資產頂讓收費方式比照一般頂讓

Spec: [`SPEC.md`](../SPEC.md) · Plan: [`tasks/plan.md`](plan.md)

Every task ends with `npx prettier --write` on the changed files, then:

```bash
npm run test:unit
npx eslint --no-eslintrc -c .eslintrc.json --ext .ts,.tsx app components constant types utils hooks lib firebase atoms
npm run build
```

Nothing is pushed until the user has reviewed. Before any dev-server check, confirm `.env.development` has `NEXT_PUBLIC_ENV_VERSION="dev"`.

---

## Phase 1: Free member access

### Task 1: The contact route returns a digital listing's contact and asset link

**Description:** Move the "what may a member read" rule into a pure helper, open it for approved digital listings, and add `assetUrl`. Write the tests first.

**Acceptance criteria:**

- [x] `memberContact(store)` returns contact and `assetUrl` for an approved digital listing, and all `""` for any other digital status, including missing
- [x] Physical listings answer as before for every status, plus `assetUrl: ""`
- [x] A non-`http(s)` `assetUrl` becomes `""`, and the result has exactly five keys

**Verification:**

- [x] `tests/unit/storeContact.test.ts` fails first, then passes
- [x] On dev, the route gives 401 without a token

**Dependencies:** None · **Scope:** M
**Files:** `utils/storeContact.ts`, `types/User.ts`, `app/api/stores/[storeId]/contact/route.ts`, `tests/unit/storeContact.test.ts`

### Task 2: The digital asset page shows the contact block

**Description:** Replace `InquiryCta` in `DigitalHolderCard` with the shared gate, and add the 「查看資產連結」 button for members.

**Acceptance criteria:**

- [ ] Signed out: blurred lines and locked buttons open the popup. Unverified: they lead to `/verify-email`. Member: real contact, buttons and asset link (signed out checked; unverified and member need a signed-in browser)
- [x] The asset link opens in a new tab with `noopener noreferrer nofollow` and fires `asset_link_click` with `store_id`
- [x] Card copy: badge 「加入會員免費查看」; sold shows 「此資產已頂讓，不再開放聯繫」 and no contact block; the holder stays 「數位資產持有人」

**Verification:**

- [x] Browser, desktop and 375 px: seeded approved, range-price and sold digital assets
- [x] A physical store page and `/store-example` look unchanged

**Dependencies:** Task 1 · **Scope:** M
**Files:** `hooks/useSellerContact.ts`, `SellerContactGate.tsx` + `.module.css`, `DigitalHolderCard.tsx` + `.module.css`

### Task 3: The popup promises contact details, and the old button is gone

**Description:** Rewrite `BUYER_CLUB_DIGITAL_COPY`, preselect 數位資產 when a lock opens the popup on a digital page, delete `InquiryCta` and retire the `digital_inquiry` source.

**Acceptance criteria:**

- [x] Digital popup copy mentions contact details and the asset link, with no fee and no 申請
- [x] Opening from a lock on a digital page preselects 數位資產; physical pages preselect nothing; an earlier choice is kept
- [x] `InquiryCta` and its CSS are deleted, and nothing refers to `digital_inquiry` in code

**Verification:**

- [x] Browser, signed out: open the popup from a lock on a digital and a physical page
- [x] `grep -rn "digital_inquiry\|InquiryCta" app atoms components constant utils` finds nothing

**Dependencies:** Task 2 · **Scope:** M
**Files:** `constant/buyerClub.ts`, `BuyerClubPopup.tsx`, `atoms/BuyerClubAtom.ts`, `utils/buyerClub.ts`, `InquiryCta.*` (delete)

### Checkpoint 1: the new buyer flow

- [x] Unit tests, lint and build pass
- [x] Signed-out HTML and public store API of a digital listing contain no phone, LINE, Threads, email, seller name or asset link
- [ ] Member view checked with the user signed in
- [ ] User review before continuing

---

## Phase 2: Remove inquiries

### Task 4: Delete the admin 詢問 page

**Description:** Remove the admin screen, its APIs and the sidebar item and badge.

**Acceptance criteria:**

- [x] The sidebar has no 詢問 item or badge and makes no count request; an emptied menu group is removed too
- [x] `/admin/inquiries` and `/api/admin/inquiries*` return 404

**Verification:**

- [ ] The remaining admin menu items still navigate and highlight correctly

**Dependencies:** Task 3 · **Scope:** M (mostly deletions)
**Files:** `components/AdminSidebar.tsx`, `atoms/InquiryAtom.ts`, `app/admin/inquiries/**`, `app/api/admin/inquiries/**`

### Task 5: Delete the buyer inquiry API and shared modules

**Description:** Remove what is now unused. Firestore documents and the rules tests that deny client access stay.

**Acceptance criteria:**

- [x] `/api/stores/[storeId]/inquiry` returns 404
- [x] Inquiry types, constants, utils, server functions and `COLLECTIONS.INQUIRY` are gone, with their barrel exports
- [x] `tests/rules/firestore.test.ts` still covers `mockInquiry` / `prodInquiry`; only its comment changes

**Verification:**

- [x] `grep -rni "inquir" app atoms components constant firebase hooks lib types utils` finds nothing
- [x] `npm run test:rules` passes

**Dependencies:** Task 4 · **Scope:** M (mostly deletions)
**Files:** the inquiry route, `firebase/serverUtils/{inquiry,index}.ts`, `firebase/constants.ts`, `types/{Inquiry,index}.ts`, `constant/inquiry.ts`, `utils/inquiry.ts`, `tests/rules/firestore.test.ts`

### Checkpoint 2

- [x] Unit tests, rules tests, lint and build pass

---

## Phase 3: Copy and docs

### Task 6: Seller copy

**Description:** Tell sellers what members see, before they submit and at the pay step.

**Acceptance criteria:**

- [x] The form says members can see contact details and the asset link, and that screenshots and photos are only for Bezold's review
- [x] The pay step (buyers foot, preview note, stats line, privacy boxes) says the same, and no longer mentions a buyer's fee
- [x] The completeness hint no longer mentions 解鎖費

**Verification:**

- [ ] Browser: `/sell?type=digital` form and pay step, desktop and 375 px

**Dependencies:** Task 3 · **Scope:** M
**Files:** `constant/digitalAsset.ts`, `constant/listingCompleteness.ts`, `DigitalFieldsSection.tsx`, `SellForm.tsx`, `PayStep/index.tsx`

### Task 7: Buyer copy, FAQ, terms and privacy

**Description:** Correct every buyer-facing and legal page. The transfer notes in `constant/digitalAsset.ts` are part of this task.

**Acceptance criteria:**

- [x] `/digital-assets` and the FAQ say members view contact details for free; the FAQ still says sellers pay NT$500
- [x] Terms §06 becomes 「數位資產賣家資料」 (free for members, what is shown, confidentiality, seller's consent, no guarantee), with no transition clause
- [x] Privacy §03 says contact details and asset links are shown to verified members only; both pages have a new effective date

**Verification:**

- [x] Browser: a digital page's notes, `/digital-assets`, `/faq`, `/terms`, `/privacy`
- [ ] User approves the terms and privacy wording

**Dependencies:** Task 3 · **Scope:** L by file count, text only
**Files:** `constant/digitalAsset.ts`, `digital-assets/page.tsx`, `DigitalAssetsTeaser.tsx`, `faq/page.tsx`, `faqData.tsx`, `terms/page.tsx`, `privacy/page.tsx`

### Task 8: Analytics docs and final sweep

**Description:** Document the event changes and prove nothing old is left.

**Acceptance criteria:**

- [x] `docs/analytics-events.md` adds `asset_link_click`, notes that digital pages now send the contact events, and marks the `digital_inquiry*` events retired with the date
- [x] Code comments that describe the old paid or anonymous-match flow are corrected

**Verification:**

- [x] `grep -rn "解鎖費\|申請了解\|付費買家" app components constant utils lib` finds nothing

**Dependencies:** Tasks 4–7 · **Scope:** S
**Files:** `docs/analytics-events.md`, stray comments

### Final checkpoint

- [ ] Spec success criteria 1–7 checked
- [x] Unit tests, rules tests, lint and build pass
- [ ] User review → push and PR, with before/after screenshots of the digital page, `/sell` pay step, `/faq` and `/terms`
- [x] No Firebase deploy needed
