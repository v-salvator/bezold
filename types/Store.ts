import { User } from "./User";
import type { Timestamp } from "firebase/firestore";
import { StoreTag } from "@/types/StoreTags";
import { StoreStatus } from "@/types/StoreStatus";
import type { DigitalAssetType, ListingType } from "@/types/DigitalAsset";
import type { SoldVia } from "@/types/SoldFeedback";
import type {
  ListingFee,
  ListingFeeReminder,
  StoreAcceleration,
} from "@/types/Payment";

export type EquipmentStatus = "all" | "none" | "partial";

// * types in client
export interface Store {
  id: string;
  storeName: string;
  location: string;
  description: string;
  tags?: StoreTag[];
  category?: string; // TODO: maybe list type of category, will not be option in the future
  price: number;
  priceNegotiable?: boolean; // price 0 + true = 面議; price 0 + false = 免頂讓金; price > 0 + true = 可面議
  currency: string; // TODO: maybe list all type of currency
  createTime: Date;
  updateTime: Date;
  images: string[];
  user?: string; // TODO: should not be optional
  userInfo?: User;
  city?: string; // TODO: will not be option in the future
  district?: string; // TODO: will not be option in the future
  status?: StoreStatus;
  areaPing?: number;
  monthlyRent?: number;
  equipment?: EquipmentStatus;
  // * ── digital assets (absent on physical stores) ──
  listingType?: ListingType; // * absent = physical
  digitalTypes?: DigitalAssetType[];
  operatingYears?: number;
  monthlyRevenue?: number; // * 平均月營收 (NT$)
  priceMax?: number; // * range upper bound; `price` is the lower bound
  assetUrl?: string; // * admin-only — blanked by omitSellerContact
  verificationImages?: string[]; // * admin/owner-only Storage paths — blanked by omitSellerContact
  // * ── listing follow-up (admin/server-written) ──
  approvedTime?: Date; // * first approval; absent on stores approved before it existed
  soldTime?: Date; // * set when the seller confirms sold from the follow-up email
  soldVia?: SoldVia;
  // * ── 刊登費 (admin/server-written; stripped from public payloads) ──
  listingFee?: ListingFee;
  listingFeeReminder?: ListingFeeReminder;
  acceleration?: StoreAcceleration; // * admin-only — 熱門加速包 bought with the listing
}

// * types in firestore doc
export interface StoreDoc {
  storeName: string;
  location: string;
  description: string;
  tags?: StoreTag[];
  category?: string; // TODO: maybe list type of category
  price: number;
  priceNegotiable?: boolean; // price 0 + true = 面議; price 0 + false = 免頂讓金; price > 0 + true = 可面議
  currency: string; // TODO: maybe list all type of currency
  createTime: Timestamp;
  updateTime: Timestamp;
  images: string[];
  user?: string; // TODO: should not be optional
  userInfo?: User;
  city?: string; // TODO: will not be option in the future
  district?: string; // TODO: will not be option in the future
  status?: StoreStatus;
  areaPing?: number;
  monthlyRent?: number;
  equipment?: EquipmentStatus;
  // * ── digital assets (absent on physical stores) ──
  listingType?: ListingType; // * absent = physical
  digitalTypes?: DigitalAssetType[];
  operatingYears?: number;
  monthlyRevenue?: number; // * 平均月營收 (NT$)
  priceMax?: number; // * range upper bound; `price` is the lower bound
  assetUrl?: string; // * admin-only — blanked by omitSellerContact
  verificationImages?: string[]; // * admin/owner-only Storage paths — blanked by omitSellerContact
  approvedTime?: Timestamp;
  soldTime?: Timestamp;
  soldVia?: SoldVia;
  listingFee?: ListingFee<Timestamp>;
  listingFeeReminder?: ListingFeeReminder<Timestamp>;
  acceleration?: StoreAcceleration<Timestamp>;
}

// * GET /api/stores/[storeId]/listing-insights — the /sell pay step's numbers
export interface MatchedBuyerSummary {
  count: number;
  // * exactly 3 rows from 3 matches, else none; labels only, never who
  samples: { cityLabel: string; budgetLabel: string }[];
}

export interface ListingInsights {
  // * null when it could not be read: the screen hides the stats band
  site: { listings: number; buyerClubMembers: number; sold: number } | null;
  matchedBuyers: MatchedBuyerSummary;
}
