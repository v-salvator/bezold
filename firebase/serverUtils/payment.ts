import { FieldPath, FieldValue } from "firebase-admin/firestore";
import { db } from "@/firebase/server";
import { COLLECTIONS } from "@/firebase/constants";
import {
  LISTING_FEE_STATUS,
  LISTING_PLAN,
  PAYMENT_PURPOSE,
  PAYMENT_STATUS,
  planAmount,
} from "@/constant/payment";
import type {
  ListingFeePaymentInfo,
  ListingPlan,
  Payment,
  PaymentDoc,
  RefundError,
  Store,
  StoreDoc,
} from "@/types";
import { checkoutPlanAction, paidResultAction } from "@/utils/payment";
import { validateRefund, type RefundInput } from "@/utils/paymentRefund";
import type { CheckoutClient } from "@/lib/analytics/measurementProtocol";

import { mapStoreDoc } from "./store";

const payments = () => db.collection(COLLECTIONS.PAYMENT);

const OPEN_STATUSES = [PAYMENT_STATUS.PENDING, PAYMENT_STATUS.AWAITING_PAYMENT];

const mapPayment = (
  snapshot: FirebaseFirestore.DocumentSnapshot<FirebaseFirestore.DocumentData>,
): Payment => {
  const {
    createTime: _createTime,
    updateTime: _updateTime,
    paidEmailSentAt: _paidEmailSentAt,
    purchaseEventSentAt: _purchaseEventSentAt,
    ...data
  } = snapshot.data() as PaymentDoc;
  return { id: snapshot.id, ...data };
};

export const getPaymentById = async (paymentId: string) => {
  const snapshot = await payments().doc(paymentId).get();
  return snapshot.exists ? mapPayment(snapshot) : null;
};

export const findPaymentByMerchantTradeNo = async (merchantTradeNo: string) => {
  const snapshot = await payments()
    .where("merchantTradeNos", "array-contains", merchantTradeNo)
    .limit(1)
    .get();
  return snapshot.empty ? null : mapPayment(snapshot.docs[0]);
};

// * the listing's payments, most recent first (admin sync, reminders)
export const findPaymentsForStore = async (storeId: string) => {
  const snapshot = await payments().where("storeId", "==", storeId).get();
  return snapshot.docs
    .sort(
      (left, right) =>
        (right.get("createTime")?.toMillis?.() ?? 0) -
        (left.get("createTime")?.toMillis?.() ?? 0),
    )
    .map(mapPayment);
};

// * every paid payment, for 刊登來源. createTime is kept (mapPayment drops it):
// * a payment whose listing was deleted is dated by it. Single-field equality,
// * no composite index.
export const findPaidPayments = async () => {
  const snapshot = await payments()
    .where("status", "==", PAYMENT_STATUS.PAID)
    .get();
  return snapshot.docs.map((doc) => ({
    ...mapPayment(doc),
    createTime: doc.get("createTime")?.toDate?.() as Date | undefined,
  }));
};

export const findLatestPaymentForStore = async (storeId: string) =>
  (await findPaymentsForStore(storeId))[0] ?? null;

// * the listing's open checkout for `plan`, or a new one. Open checkouts for
// * the other plan are superseded, never re-priced. The doc id (Firestore's
// * 20-character random id) is what /pay/{paymentId} and QR codes carry.
export const getOrCreateListingFeePayment = async (
  store: Store,
  uid: string,
  plan: ListingPlan = LISTING_PLAN.LISTING,
) =>
  db.runTransaction(async (transaction) => {
    const open = await transaction.get(
      payments()
        .where("storeId", "==", store.id)
        .where("status", "in", OPEN_STATUSES),
    );
    const { reuseId, supersedeIds } = checkoutPlanAction(
      open.docs.map((doc) => ({
        id: doc.id,
        plan: (doc.data() as PaymentDoc).plan,
      })),
      plan,
    );
    if (reuseId) return reuseId;

    for (const id of supersedeIds) {
      transaction.update(payments().doc(id), {
        status: PAYMENT_STATUS.SUPERSEDED,
        updateTime: FieldValue.serverTimestamp(),
      });
    }
    const reference = payments().doc();
    const payment: Omit<PaymentDoc, "createTime" | "updateTime"> = {
      purpose: PAYMENT_PURPOSE.LISTING_FEE,
      plan,
      storeId: store.id,
      uid,
      amount: planAmount(plan),
      status: PAYMENT_STATUS.PENDING,
      merchantTradeNos: [],
    };
    transaction.create(reference, {
      ...payment,
      createTime: FieldValue.serverTimestamp(),
      updateTime: FieldValue.serverTimestamp(),
    });
    return reference.id;
  });

// * remember a new checkout attempt before sending the seller to ECPay
export const addMerchantTradeNo = async (
  paymentId: string,
  merchantTradeNo: string,
) =>
  payments()
    .doc(paymentId)
    .update({
      merchantTradeNos: FieldValue.arrayUnion(merchantTradeNo),
      updateTime: FieldValue.serverTimestamp(),
    });

// * the GA IDs /pay reported for one checkout attempt. False when the trade
// * number isn't one of this payment's (nothing is written then).
export const recordCheckoutClient = async (
  paymentId: string,
  merchantTradeNo: string,
  ids: { clientId: string; sessionId?: string },
) =>
  db.runTransaction(async (transaction) => {
    const reference = payments().doc(paymentId);
    const snapshot = await transaction.get(reference);
    const payment = snapshot.data() as PaymentDoc | undefined;
    if (!payment?.merchantTradeNos.includes(merchantTradeNo)) return false;
    const client: CheckoutClient = {
      clientId: ids.clientId,
      ...(ids.sessionId && { sessionId: ids.sessionId }),
      recordedAt: Date.now(),
    };
    // * FieldPath keeps the trade number one key, whatever it contains
    transaction.update(
      reference,
      new FieldPath("checkoutClients", merchantTradeNo),
      client,
    );
    return true;
  });

// * ECPay RtnCode values (form posts send them as strings)
const RTN_PAID = "1";
const RTN_ATM_CODE_ISSUED = "2";
const RTN_CVS_CODE_ISSUED = "10100073";

export type EcpayResultOutcome =
  | "paid" // * this result made the listing paid
  | "already_paid"
  | "duplicate_paid" // * paid twice, or for a listing already settled: refund by hand
  | "awaiting_payment"
  | "rejected" // * wrong merchant, amount or store: recorded, never applied
  | "recorded" // * any other RtnCode, e.g. a failed card
  | "unknown_trade"; // * no payment has this MerchantTradeNo

const paymentInfoFrom = (
  params: Record<string, string>,
): ListingFeePaymentInfo => ({
  paymentType: params.PaymentType ?? "",
  expireDate: params.ExpireDate ?? "",
  ...(params.BankCode && { bankCode: params.BankCode }),
  ...(params.vAccount && { account: params.vAccount }),
  ...(params.PaymentNo && { paymentNo: params.PaymentNo }),
});

// * apply an already-verified ECPay result (ReturnURL, PaymentInfoURL or
// * QueryTradeInfo) to its payment and listing. Idempotent: ECPay resends a
// * notification up to 4 times, and admins may re-query a paid order.
export const applyEcpayResult = async ({
  params,
  merchantId,
  allowSimulatedPayment,
}: {
  params: Record<string, string>;
  merchantId: string;
  allowSimulatedPayment: boolean;
}): Promise<EcpayResultOutcome> => {
  const merchantTradeNo = params.MerchantTradeNo ?? "";
  const found = merchantTradeNo
    ? await findPaymentByMerchantTradeNo(merchantTradeNo)
    : null;
  if (!found) return "unknown_trade";

  const paymentReference = payments().doc(found.id);
  const storeReference = db.collection(COLLECTIONS.STORE).doc(found.storeId);

  return db.runTransaction(async (transaction) => {
    const [paymentSnapshot, storeSnapshot] = await Promise.all([
      transaction.get(paymentReference),
      transaction.get(storeReference),
    ]);
    const payment = paymentSnapshot.data() as PaymentDoc;
    const store = storeSnapshot.data() as StoreDoc | undefined;
    const rtnCode = params.RtnCode ?? "";

    const record = {
      rtnCode,
      rtnMsg: params.RtnMsg ?? "",
      ...(params.TradeNo && { tradeNo: params.TradeNo }),
      ...(params.PaymentType && { paymentType: params.PaymentType }),
      ...(params.PaymentDate && { paymentDate: params.PaymentDate }),
      ...(params.SimulatePaid && {
        simulatePaid: params.SimulatePaid === "1",
      }),
      updateTime: FieldValue.serverTimestamp(),
    };

    const mismatch =
      params.MerchantID !== merchantId ||
      // * QueryTradeInfo reports TradeAmt; notifications send TradeAmt too
      Number(params.TradeAmt) !== payment.amount ||
      (params.CustomField2 !== undefined &&
        params.CustomField2 !== payment.storeId) ||
      !store;
    if (mismatch) {
      transaction.update(paymentReference, {
        ...record,
        lastError: "mismatch",
      });
      return "rejected";
    }

    if (rtnCode === RTN_PAID) {
      if (params.SimulatePaid === "1" && !allowSimulatedPayment) {
        transaction.update(paymentReference, {
          ...record,
          lastError: "simulated_payment",
        });
        return "rejected";
      }
      const action = paidResultAction({
        paymentId: found.id,
        paymentStatus: payment.status,
        paidMerchantTradeNo: payment.paidMerchantTradeNo,
        merchantTradeNo,
        fee: store.listingFee,
      });
      if (action === "already_paid") return "already_paid";
      if (action === "duplicate_paid") {
        // * money taken twice (a second order, or another payment already
        // * settled the listing): record it for a manual refund, change
        // * nothing on the listing
        transaction.update(paymentReference, {
          ...(payment.status !== PAYMENT_STATUS.PAID && {
            ...record,
            status: PAYMENT_STATUS.PAID,
            paidMerchantTradeNo: merchantTradeNo,
          }),
          duplicatePaid: FieldValue.arrayUnion(merchantTradeNo),
          updateTime: FieldValue.serverTimestamp(),
        });
        return "duplicate_paid";
      }
      const plan = payment.plan ?? LISTING_PLAN.LISTING;
      transaction.update(paymentReference, {
        ...record,
        status: PAYMENT_STATUS.PAID,
        paidMerchantTradeNo: merchantTradeNo,
        lastError: FieldValue.delete(),
      });
      transaction.update(storeReference, {
        listingFee: {
          status: LISTING_FEE_STATUS.PAID,
          paymentId: found.id,
          paidAt: FieldValue.serverTimestamp(),
          paymentType: params.PaymentType ?? "",
          plan,
        },
        ...(plan === LISTING_PLAN.BUNDLE && {
          acceleration: {
            plan: "hot",
            source: "bundle",
            paymentId: found.id,
            paidAt: FieldValue.serverTimestamp(),
          },
        }),
      });
      return "paid";
    }

    const codeIssued =
      rtnCode === RTN_ATM_CODE_ISSUED || rtnCode === RTN_CVS_CODE_ISSUED;
    const feeSettled =
      store.listingFee?.status === LISTING_FEE_STATUS.PAID ||
      store.listingFee?.status === LISTING_FEE_STATUS.WAIVED;
    // * a superseded checkout's code is still payable, but the listing
    // * follows the seller's current checkout
    const superseded = payment.status === PAYMENT_STATUS.SUPERSEDED;
    if (
      codeIssued &&
      payment.status !== PAYMENT_STATUS.PAID &&
      !superseded &&
      !feeSettled
    ) {
      const paymentInfo = paymentInfoFrom(params);
      transaction.update(paymentReference, {
        ...record,
        status: PAYMENT_STATUS.AWAITING_PAYMENT,
      });
      transaction.update(storeReference, {
        listingFee: {
          status: LISTING_FEE_STATUS.AWAITING_PAYMENT,
          paymentId: found.id,
          paymentInfo,
        },
      });
      return "awaiting_payment";
    }

    // * a later failed or code-issued attempt never overwrites a paid record
    if (payment.status === PAYMENT_STATUS.PAID) return "already_paid";
    transaction.update(paymentReference, record);
    return "recorded";
  });
};

// * claim the one 付款成功信 for a paid payment: true once, false after that
// * (a resent notification or an admin re-check must not email twice)
export const claimPaidEmail = async (paymentId: string) =>
  db.runTransaction(async (transaction) => {
    const reference = payments().doc(paymentId);
    const snapshot = await transaction.get(reference);
    const payment = snapshot.data() as PaymentDoc | undefined;
    if (payment?.status !== PAYMENT_STATUS.PAID || payment.paidEmailSentAt) {
      return false;
    }
    transaction.update(reference, {
      paidEmailSentAt: FieldValue.serverTimestamp(),
    });
    return true;
  });

// * the send failed or had nowhere to go: let a later attempt try again
export const releasePaidEmailClaim = async (paymentId: string) =>
  payments().doc(paymentId).update({ paidEmailSentAt: FieldValue.delete() });

// * claim the one GA4 purchase hit for a paid payment: the paid payment
// * once, null after that (resent notifications, admin re-checks)
export const claimPurchaseEvent = async (paymentId: string) =>
  db.runTransaction(async (transaction) => {
    const reference = payments().doc(paymentId);
    const snapshot = await transaction.get(reference);
    const payment = snapshot.data() as PaymentDoc | undefined;
    if (
      payment?.status !== PAYMENT_STATUS.PAID ||
      payment.purchaseEventSentAt
    ) {
      return null;
    }
    transaction.update(reference, {
      purchaseEventSentAt: FieldValue.serverTimestamp(),
    });
    return mapPayment(snapshot);
  });

// * the hit failed or was refused: leave the payment unclaimed, so the
// * missing hit shows (no purchaseEventSentAt) and a later send can claim it
export const releasePurchaseEventClaim = async (paymentId: string) =>
  payments()
    .doc(paymentId)
    .update({ purchaseEventSentAt: FieldValue.delete() });

// * record or replace the refund on one paid order (issue #144). Record-only:
// * the money goes back by hand in ECPay or by bank transfer, and nothing else
// * on the payment or the listing changes.
export const recordRefund = async ({
  paymentId,
  input,
  adminUid,
  now,
}: {
  paymentId: string;
  input: RefundInput & { merchantTradeNo: string };
  adminUid: string;
  now: Date;
}): Promise<RefundError | "not_found" | null> =>
  db.runTransaction(async (transaction) => {
    const reference = payments().doc(paymentId);
    const snapshot = await transaction.get(reference);
    if (!snapshot.exists) return "not_found";
    const error = validateRefund(snapshot.data() as PaymentDoc, input, now);
    if (error) return error;
    // * a FieldPath, so the key is never read as a nested path
    transaction.update(
      reference,
      new FieldPath("refunds", input.merchantTradeNo),
      {
        amount: input.amount,
        refundedOn: input.refundedOn,
        note: input.note,
        recordedBy: adminUid,
        recordedAt: FieldValue.serverTimestamp(),
      },
      "updateTime",
      FieldValue.serverTimestamp(),
    );
    return null;
  });

// * remove one order's refund record; the removed amount, for the audit line
export const deleteRefund = async (
  paymentId: string,
  merchantTradeNo: string,
): Promise<{ amount: number } | "not_found"> =>
  db.runTransaction(async (transaction) => {
    const reference = payments().doc(paymentId);
    const snapshot = await transaction.get(reference);
    const refund = (snapshot.data() as PaymentDoc | undefined)?.refunds?.[
      merchantTradeNo
    ];
    if (!refund) return "not_found";
    transaction.update(
      reference,
      new FieldPath("refunds", merchantTradeNo),
      FieldValue.delete(),
      "updateTime",
      FieldValue.serverTimestamp(),
    );
    return { amount: refund.amount };
  });

const stores = () => db.collection(COLLECTIONS.STORE);

// * after Brevo accepted a 未付款提醒信 (store.listingFeeReminder is
// * admin/server-only, so the seller's rules never see it change)
export const recordReminderSent = async (storeId: string, automatic: boolean) =>
  stores()
    .doc(storeId)
    .update({
      "listingFeeReminder.lastSentAt": FieldValue.serverTimestamp(),
      "listingFeeReminder.sentCount": FieldValue.increment(1),
      "listingFeeReminder.lastError": FieldValue.delete(),
      ...(automatic && {
        "listingFeeReminder.autoSentAt": FieldValue.serverTimestamp(),
      }),
    });

export const recordReminderError = async (storeId: string, error: string) =>
  stores()
    .doc(storeId)
    .set(
      {
        listingFeeReminder: {
          lastError: error,
          sentCount: FieldValue.increment(0),
        },
      },
      { merge: true },
    );

// * stores the reminder cron looks at: created from 12/1 (single-field range,
// * no composite index); status, fee and reminder state are filtered in code
export const findStoresCreatedSince = async (start: Date) => {
  const snapshot = await stores().where("createTime", ">=", start).get();
  return snapshot.docs.map(mapStoreDoc);
};
