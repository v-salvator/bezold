// * no runtime `@/` imports here — tests/unit runs this file with plain
// * `node --test`, which cannot resolve the alias. Type-only imports are fine.
import { PAYMENT_STATUS } from "../constant/payment.ts";
import { taiwanDay } from "./listingSources.ts";
import type { Payment } from "@/types";

export const REFUND_NOTE_MAX_LENGTH = 200;

export const REFUND_ERRORS = {
  not_paid: "這筆付款不是已付款狀態，不能記錄退款",
  unknown_order: "找不到這筆綠界訂單",
  invalid_amount: "退款金額需為 1 到訂單金額之間的整數",
  invalid_date: "退款日期需介於付款日與今天之間",
  note_too_long: `備註最多 ${REFUND_NOTE_MAX_LENGTH} 字`,
} as const;

export type RefundError = keyof typeof REFUND_ERRORS;

export type RefundablePayment = Pick<
  Payment,
  | "status"
  | "amount"
  | "simulatePaid"
  | "paidMerchantTradeNo"
  | "duplicatePaid"
  | "paymentDate"
  | "refunds"
>;

export interface OrderRefund {
  amount: number;
  refundedOn: string;
  note: string;
}

// * an ECPay order that took money: the one that paid, or a duplicate
export interface PaidOrder {
  merchantTradeNo: string;
  amount: number;
  duplicate: boolean;
  refund?: OrderRefund;
}

// * the orders a refund can be recorded on, the paid one first. Simulated
// * payments took no money, so they have none.
export const paidOrders = (payment: RefundablePayment): PaidOrder[] => {
  const paid = payment.paidMerchantTradeNo;
  if (payment.status !== PAYMENT_STATUS.PAID || payment.simulatePaid || !paid)
    return [];
  const orders = [paid, ...(payment.duplicatePaid ?? [])].filter(
    (merchantTradeNo, index, all) => all.indexOf(merchantTradeNo) === index,
  );
  return orders.map((merchantTradeNo) => {
    const refund = payment.refunds?.[merchantTradeNo];
    return {
      merchantTradeNo,
      amount: payment.amount,
      duplicate: merchantTradeNo !== paid,
      ...(refund && {
        refund: {
          amount: refund.amount,
          refundedOn: refund.refundedOn,
          note: refund.note ?? "",
        },
      }),
    };
  });
};

export interface RefundInput {
  merchantTradeNo: unknown;
  amount: unknown;
  refundedOn: unknown;
  note: unknown;
}

const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

// * a real calendar day: 2026-02-30 is refused
const isCalendarDay = (value: unknown): value is string =>
  typeof value === "string" &&
  DAY_PATTERN.test(value) &&
  new Date(`${value}T00:00:00Z`).toISOString().startsWith(value);

// * ECPay's yyyy/MM/dd HH:mm:ss (Taiwan) → YYYY-MM-DD, or "" when absent
const paymentDay = (paymentDate: string | undefined) =>
  paymentDate ? paymentDate.slice(0, 10).replaceAll("/", "-") : "";

// * the first reason this refund can't be recorded on the payment, or null
export const validateRefund = (
  payment: RefundablePayment,
  input: RefundInput,
  now: Date,
): RefundError | null => {
  const orders = paidOrders(payment);
  if (orders.length === 0) return "not_paid";
  const order = orders.find(
    (candidate) => candidate.merchantTradeNo === input.merchantTradeNo,
  );
  if (!order) return "unknown_order";
  const { amount, refundedOn, note } = input;
  if (
    typeof amount !== "number" ||
    !Number.isInteger(amount) ||
    amount < 1 ||
    amount > order.amount
  )
    return "invalid_amount";
  // * YYYY-MM-DD strings compare in calendar order
  if (
    !isCalendarDay(refundedOn) ||
    refundedOn < paymentDay(payment.paymentDate) ||
    refundedOn > taiwanDay(now)
  )
    return "invalid_date";
  if (typeof note !== "string" || note.length > REFUND_NOTE_MAX_LENGTH)
    return "note_too_long";
  return null;
};
