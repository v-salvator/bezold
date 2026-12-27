// * no runtime `@/` imports here — tests/unit runs this file with plain
// * `node --test`, which cannot resolve the alias. Type-only imports are fine.
import { LISTING_TYPE } from "../types/DigitalAsset.ts";
import { STORE_STATUS } from "../types/StoreStatus.ts";
import type { Store, StoreContact } from "@/types";

type ContactSource = Pick<Store, "status" | "listingType" | "assetUrl"> & {
  userInfo?: Partial<NonNullable<Store["userInfo"]>>;
};

// * only the sell form checks the link, so never trust what is stored: a
// * javascript: URL must not reach a clickable <a>
const safeHttpUrl = (value: string | undefined) => {
  const url = (value ?? "").trim();
  return /^https?:\/\/\S+$/i.test(url) ? url : "";
};

const isDigital = (store: ContactSource) =>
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
