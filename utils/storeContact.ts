// * no runtime `@/` imports here — tests/unit runs this file with plain
// * `node --test`, which cannot resolve the alias. Type-only imports are fine.
import { LISTING_TYPE } from "../types/DigitalAsset.ts";
import { STORE_STATUS } from "../types/StoreStatus.ts";
import type { SellerContact, Store, StoreContact } from "@/types";

type ContactSource = Pick<Store, "status" | "listingType" | "assetUrl"> & {
  userInfo?: Partial<NonNullable<Store["userInfo"]>>;
};

// * only the sell form checks the link, so never trust what is stored: a
// * javascript: URL must not reach a clickable <a>
const safeHttpUrl = (value: string | undefined) => {
  const url = (value ?? "").trim();
  return /^https?:\/\/\S+$/i.test(url) ? url : "";
};

const isDigital = (store: Pick<Store, "listingType">) =>
  store.listingType === LISTING_TYPE.DIGITAL;

// * a digital asset opens only while it is live. Physical stores are closed
// * once sold, and drafts are only shown to the seller for approval.
const isContactOpen = (store: ContactSource) =>
  isDigital(store)
    ? store.status === STORE_STATUS.APPROVED
    : store.status !== STORE_STATUS.SOLD && store.status !== STORE_STATUS.DRAFT;

// * what a verified member may read. A digital asset's screenshots and photos
// * are never part of this — they stay with Bezold.
export const memberContact = (store: ContactSource): StoreContact => {
  const open = isContactOpen(store);
  const userInfo = open ? store.userInfo : undefined;
  return {
    phone: userInfo?.phone ?? "",
    lineId: userInfo?.lineId ?? "",
    threadsId: userInfo?.threadsId ?? "",
    email: userInfo?.email ?? "",
    assetUrl: open && isDigital(store) ? safeHttpUrl(store.assetUrl) : "",
  };
};

// * ── Seller contact ────────────────────────────────────────────────────────
// * Real phone / LINE / Threads / email never reach a logged-out visitor's HTML or the
// * public store API — the fields are blanked, including whether the seller
// * filled them in at all. Signed-in members read the real values from
// * GET /api/stores/[id]/contact (see SellerContactGate).

const EMPTY_CONTACT: SellerContact = {
  phone: "",
  lineId: "",
  threadsId: "",
  email: "",
};

// * assetUrl (members only) and verificationImages (admin/owner-only) go through
// * the same gate — blanked when present, never added when absent. Digital
// * assets are listed anonymously: even the seller's name and photos are dropped.
export function omitSellerContact(store: Store): Store {
  const publicStore = { ...store };
  if (isDigital(store)) {
    delete publicStore.userInfo;
    publicStore.images = [];
  } else if (store.userInfo)
    publicStore.userInfo = { ...store.userInfo, ...EMPTY_CONTACT };
  if (store.assetUrl !== undefined) publicStore.assetUrl = "";
  if (store.verificationImages !== undefined)
    publicStore.verificationImages = [];
  // * 刊登費 state is the seller's business (it can hold an ATM account)
  delete publicStore.listingFee;
  delete publicStore.listingFeeReminder;
  // * 加速包 records are admin-only (`acceleration` holds the payment id)
  delete publicStore.acceleration;
  delete publicStore.marquee;
  // * 「您從哪裡知道 Bezold？」 is for marketing only
  delete publicStore.acquisitionSource;
  delete publicStore.acquisitionSourceOther;
  return publicStore;
}
