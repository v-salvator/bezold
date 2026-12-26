# Spec: 數位資產頂讓收費方式比照一般頂讓

Status: **approved** (2026-12-26). One capability, one PR.

The previous spec (刊登來源 ＋ 退款紀錄, #144) has shipped (#146, #147); it lives in git history.

## Objective

Make 數位資產頂讓 charge the same way as a normal 頂讓: the seller pays the 刊登費, and the buyer pays nothing but must join 買家俱樂部 (free account, verified email).

|                                  | Normal 頂讓                  | 數位資產 today                                    | 數位資產 after                  |
| -------------------------------- | ---------------------------- | ------------------------------------------------- | ------------------------------- |
| Seller                           | 刊登費 NT$500, or the bundle | Same, since 2026-12-01                            | **No change**                   |
| Buyer                            | Free, members only           | 賣家資料解鎖費 (0.5%, NT$500–5,000), paid by DM   | **Free, members only**          |
| How the buyer reaches the seller | Contact unlocks on the page  | 「我有興趣，想申請了解」 → admin inbox → DM → pay | **Contact unlocks on the page** |

The seller side already works: `/sell`, `/my-listings`, ECPay, reminders and the approval check do not depend on listing type. This work removes the buyer's fee and the inquiry flow, and corrects the copy.

### User stories

- **Visitor:** on a digital asset page I see locked contact details. Clicking a lock opens the 買家俱樂部 popup.
- **Member:** with a verified email, I see the seller's phone / LINE / Threads / email and the asset link right away, free, and contact the seller myself.
- **Seller:** before I submit, the form tells me that members will see my contact details and asset link, and that my screenshots stay with Bezold.
- **Admin:** I no longer handle inquiries or collect 解鎖費 by DM.

### Decisions (confirmed 2026-12-26)

| Question                  | Decision                                                                                    |
| ------------------------- | ------------------------------------------------------------------------------------------- |
| What a member sees free   | Contact details **and the asset link**. Not the screenshots or photos.                      |
| Existing digital listings | All switch at release. No per-listing consent field and no individual notice.               |
| Inquiry flow              | Remove all of it now: button, APIs, admin 詢問 page, sidebar badge. Firestore records stay. |
| Announcement              | None: no site notice and no message to existing sellers. The change is live on deploy.      |
| Past 解鎖費 payments      | There are none, and no inquiry is open, so /terms needs no transition clause.               |

### Assumptions (correct me if wrong)

1. "Join 買家俱樂部" means the same gate as normal 頂讓: any signed-in account with a verified email.
2. The public page stays anonymous: no seller name, photos, asset link or contact details for non-members. The card still says 「數位資產持有人」, for members too.
3. Only **approved** digital listings reveal anything. The current inquiry flow has the same limit.
4. The 刊登費 amount, the bundle and the 2026-12-01 start date do not change. Listings created before that date still never pay.

## Behaviour

### Contact API: `GET /api/stores/[storeId]/contact`

Still the only read path, still behind `verifyUserToken`. The response gains `assetUrl`:

```ts
export interface StoreContact extends SellerContact {
  assetUrl: string; // * "" on physical stores and whenever contact is withheld
}
```

| Listing                              | Response                      |
| ------------------------------------ | ----------------------------- |
| Physical                             | As today, plus `assetUrl: ""` |
| Digital, approved                    | Contact and `assetUrl`        |
| Digital, any other or missing status | All fields `""`               |
| Not signed in / email not verified   | 401 / 403, as today           |

- The choice of fields lives in a pure helper, so a unit test can pin it.
- `assetUrl` is returned only when it starts with `http://` or `https://`, otherwise `""`. Only the form checks this today, so a stored `javascript:` link must never become a clickable link.
- `verificationImages` and `images` never appear in the response.
- `omitSellerContact()` does not change: public payloads stay blank.

### Digital asset page

`DigitalHolderCard` drops `InquiryCta` and reuses `SellerContactLines` and `SellerContactCta`:

| Viewer                  | Sees                                                                                                        |
| ----------------------- | ----------------------------------------------------------------------------------------------------------- |
| Signed out              | Blurred placeholders and locked buttons; a click opens the popup                                            |
| Signed in, not verified | The same, leading to `/verify-email` and back                                                               |
| Member                  | Real contact details, contact buttons, and 「查看資產連結」 (new tab, `rel="noopener noreferrer nofollow"`) |
| Anyone, sold listing    | No contact block; 「此資產已頂讓，不再開放聯繫」                                                            |

- The locked state looks the same whatever the seller filled in.
- The 「付費查看」 badge becomes 「加入會員免費查看」.
- `StorePriceCard` and `/store-example` look and behave as before.

### 買家俱樂部 popup

- `BUYER_CLUB_DIGITAL_COPY` promises contact details and the asset link after joining, with no fee and no 申請.
- 數位資產 is still preselected as the category. That now triggers when a contact lock opens the popup on a digital page, because the `digital_inquiry` source is gone.

### Removed

- `InquiryCta` and its CSS, `/api/stores/[storeId]/inquiry`, `/api/admin/inquiries/**`, `/admin/inquiries`, the 詢問 menu item and badge.
- `types/Inquiry.ts`, `constant/inquiry.ts`, `utils/inquiry.ts`, `atoms/InquiryAtom.ts`, `firebase/serverUtils/inquiry.ts`, `COLLECTIONS.INQUIRY`, the `digital_inquiry` popup source.
- **Kept:** the `prodInquiry` / `mockInquiry` documents, and the rules tests proving clients cannot read them (they hold buyers' personal data).

### Copy

No page mentions 解鎖費 or 申請了解.

| File                                                       | Change                                                                                                                    |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `constant/digitalAsset.ts`                                 | Subtitle, public warning, transfer notes 1–2, screenshot guide                                                            |
| `constant/buyerClub.ts`, `constant/listingCompleteness.ts` | Popup copy; completeness hint                                                                                             |
| `components/storeForm/DigitalFieldsSection.tsx`            | Asset link note: 不會公開；加入買家俱樂部的會員可以看到                                                                   |
| `sell/_components/SellForm.tsx`, `PayStep/index.tsx`       | Early-listing and photo notes; buyers foot, preview note, stats line, privacy boxes                                       |
| `digital-assets/page.tsx`, `DigitalAssetsTeaser.tsx`       | Meta description; step copy                                                                                               |
| `faq/_components/faqData.tsx`, `faq/page.tsx`              | Rewrite the three digital answers and the section subtitle                                                                |
| `terms/page.tsx`                                           | §06 becomes 「數位資產賣家資料」: free for members, what is shown, confidentiality, seller's consent. New effective date. |
| `privacy/page.tsx`                                         | §03 says contact is 公開顯示; correct it to members only and add the asset link. New effective date.                      |

Final wording is reviewed by the user in the PR. /terms and /privacy should get a legal read.

### Analytics (`docs/analytics-events.md`)

- Digital pages now send the existing `contact_gate_view`, `contact_gate_click` and `seller_contact_*` events, so they appear in admin store analytics with no extra work.
- New: `asset_link_click` (`store_id`), when a member opens the asset link.
- `digital_inquiry_click`, `digital_inquiry_submit` and the `digital_inquiry` entry point are marked retired, with the date.

## Tech Stack

Next.js 14 App Router, TypeScript, Jotai, CSS Modules + Tailwind, Firebase. No new dependency, Firestore field, index, rule or environment variable.

## Commands

```bash
nvm use
npm run dev
npm run test:unit
npm run test:rules   # emulators, Java 21
npx eslint --no-eslintrc -c .eslintrc.json <changed files>   # lint inside a worktree
npx prettier --write <changed files>
npm run build
```

## Project Structure

```
app/api/stores/[storeId]/contact/route.ts    → returns contact + assetUrl
app/(new)/store/[storeId]/_components/       → DigitalHolderCard, SellerContactGate, BuyerClubPopup
hooks/useSellerContact.ts                    → carries assetUrl
utils/storeContact.ts                        → new pure helper
types/User.ts                                → StoreContact
tests/unit/storeContact.test.ts              → new
```

## Code Style

Pure helpers use relative runtime imports, readable names and `// *` comments for the why:

```ts
// * what a verified member may read. Digital assets open only once approved;
// * screenshots are never part of this, they stay with Bezold.
export const memberContact = (store: ContactSource): StoreContact => {
  if (!isContactOpen(store)) return EMPTY_STORE_CONTACT;
  const { userInfo } = store;
  return {
    phone: userInfo?.phone ?? "",
    lineId: userInfo?.lineId ?? "",
    threadsId: userInfo?.threadsId ?? "",
    email: userInfo?.email ?? "",
    assetUrl: isDigital(store) ? safeHttpUrl(store.assetUrl) : "",
  };
};
```

An element with a CSS module class takes no Tailwind classes. Use `cn()` for conditional classes.

## Testing Strategy

- **Unit, written first** (`tests/unit/storeContact.test.ts`): digital by status (approved, pending, rejected, draft, sold, missing); physical unchanged for every status; missing `userInfo` gives `""`; unsafe or empty `assetUrl` gives `""`; the result has exactly the five keys, so screenshots cannot leak.
- **Rules:** no change; the existing suite, inquiry tests included, still passes.
- **Browser (dev, mock data):** signed out, unverified, member and sold on a digital page; one physical page and `/store-example` for regressions; 375 px and desktop. The signed-out sign-up check is the user's.
- **Leak check:** the signed-out HTML of a digital page contains no phone, LINE, email, seller name or asset link.
- **PR:** before/after screenshots of the digital page, `/sell` pay step, `/faq` and `/terms`.

## Boundaries

- **Always:** keep contact and `assetUrl` out of public payloads; read them only through the contact route; run unit tests, lint, prettier and build before handing over; let the user review before committing.
- **Ask first:** changing the 刊登費 or bundle; showing screenshots or the seller's name; new Firestore fields; reading prod data; emailing sellers or buyers.
- **Never:** delete inquiry records; weaken `verifyUserToken`; edit rules or indexes in the Firebase console; push to `main`.

## Success Criteria

1. A verified member sees contact details and the asset link on an approved digital listing without paying or applying.
2. A signed-out or unverified visitor gets neither, in the page, its HTML or the API.
3. Screenshots and photos reach no buyer through any page or API.
4. 「我有興趣，想申請了解」, the inquiry APIs and the admin 詢問 page are gone; their URLs return 404.
5. `grep -rn "解鎖費\|申請了解" app components constant utils lib` finds nothing.
6. Normal 頂讓 pages, seller payment and `/my-listings` behave as before.
7. Unit tests, rules tests, lint and build pass.

## Rollout (the user)

Merge and deploy. No Firebase deploy is needed, and there is nothing to finish or announce first.

## Known limits

- Any free account can see which asset is for sale and who sells it. The fee used to filter for serious buyers; an email check is a much lower bar.
- Existing sellers accepted terms that shared their data only with paying buyers. The user decided on 2026-12-26 to switch them without notice, knowing that and the 7-day announcement promised in /terms §08.
- /terms §03 still says only physical stores are accepted, which contradicts digital listings. It was already there and is not changed here unless the user asks.

## Open Questions

None.
