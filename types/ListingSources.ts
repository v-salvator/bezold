import type { ListingFeeStatus, ListingPlan } from "./Payment";
import type { StoreStatus } from "./StoreStatus";

// * GET /api/admin/listing-sources (issue #144): only what the 刊登來源 page
// * needs. Never seller contact, the seller uid, or a refund's note. Dates are
// * ISO strings, because the payload is JSON.

export interface ListingSourceListing {
  id: string;
  storeName: string;
  createTime: string;
  status: StoreStatus;
  acquisitionSource: string; // * "" when the seller never answered
  acquisitionSourceOther: string;
  listingFee?: {
    status: ListingFeeStatus;
    paymentId?: string;
    paidAt?: string;
    plan?: ListingPlan;
  };
}

export interface ListingSourceRefund {
  amount: number;
  refundedOn: string; // * YYYY-MM-DD
}

// * a paid payment (the API returns no others)
export interface ListingSourcePayment {
  id: string;
  storeId: string;
  plan?: ListingPlan;
  amount: number;
  paymentType: string;
  paymentDate: string; // * ECPay's yyyy/MM/dd HH:mm:ss, Taiwan time
  tradeNo: string;
  paidMerchantTradeNo: string;
  duplicatePaid: string[];
  simulatePaid: boolean;
  createTime: string;
  // * keyed by MerchantTradeNo
  refunds: Record<string, ListingSourceRefund>;
}

export interface ListingSourcesResponse {
  listings: ListingSourceListing[];
  payments: ListingSourcePayment[];
  // * store ids of paid payments whose listing doc no longer exists
  deletedStoreIds: string[];
}
