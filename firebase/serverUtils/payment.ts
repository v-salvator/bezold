import { FieldValue } from "firebase-admin/firestore";
import { db } from "@/firebase/server";
import { COLLECTIONS } from "@/firebase/constants";
import {
  LISTING_FEE_AMOUNT,
  PAYMENT_PURPOSE,
  PAYMENT_STATUS,
} from "@/constant/payment";
import type { Payment, PaymentDoc, Store } from "@/types";

const payments = () => db.collection(COLLECTIONS.PAYMENT);

const OPEN_STATUSES = [PAYMENT_STATUS.PENDING, PAYMENT_STATUS.AWAITING_PAYMENT];

const mapPayment = (
  snapshot: FirebaseFirestore.DocumentSnapshot<FirebaseFirestore.DocumentData>,
): Payment => {
  const {
    createTime: _createTime,
    updateTime: _updateTime,
    paidEmailSentAt: _paidEmailSentAt,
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

// * the listing's open checkout, or a new one. The doc id (Firestore's
// * 20-character random id) is what /pay/{paymentId} and QR codes carry.
export const getOrCreateListingFeePayment = async (store: Store, uid: string) =>
  db.runTransaction(async (transaction) => {
    const open = await transaction.get(
      payments()
        .where("storeId", "==", store.id)
        .where("status", "in", OPEN_STATUSES)
        .limit(1),
    );
    if (!open.empty) return open.docs[0].id;

    const reference = payments().doc();
    const payment: Omit<PaymentDoc, "createTime" | "updateTime"> = {
      purpose: PAYMENT_PURPOSE.LISTING_FEE,
      storeId: store.id,
      uid,
      amount: LISTING_FEE_AMOUNT,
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
