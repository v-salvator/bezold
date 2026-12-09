import { NextRequest, NextResponse } from "next/server";
import { verifyAdminToken } from "@/lib/verifyAdminToken";
import { getEcpayConfig } from "@/lib/ecpay/config";
import { queryTradeInfo } from "@/lib/ecpay/aio";
import {
  applyEcpayResult,
  findPaymentsForStore,
} from "@/firebase/serverUtils/payment";
import { PAYMENT_STATUS } from "@/constant/payment";
import { sendListingFeePaidEmail } from "@/lib/payment/paidEmail";
import { sendListingFeePurchaseEvent } from "@/lib/payment/purchaseEvent";

export const dynamic = "force-dynamic";

// * at most this many recent attempts are queried per click (ECPay throttles)
const MAX_QUERIES = 3;

// * 重新查詢付款 { storeId }: ask ECPay about the listing's latest checkout
// * attempts and apply a paid one exactly like the ReturnURL would. For a
// * missed notification the listing has no paymentId yet, so look it up here.
export async function POST(request: NextRequest) {
  const { error } = await verifyAdminToken(request);
  if (error) return error;

  const body = await request.json().catch(() => null);
  if (typeof body?.storeId !== "string" || body.storeId === "") {
    return NextResponse.json({ error: "invalid_field" }, { status: 400 });
  }

  const storePayments = await findPaymentsForStore(body.storeId);
  if (storePayments.length === 0) {
    return NextResponse.json({ outcome: "no_payment" });
  }
  // * superseded checkouts too: a seller may have paid the plan they left
  const unpaid = storePayments.filter(
    (payment) => payment.status !== PAYMENT_STATUS.PAID,
  );
  if (unpaid.length === 0) {
    return NextResponse.json({ outcome: "already_paid" });
  }

  const config = getEcpayConfig();
  const recent = unpaid
    .flatMap((payment) =>
      [...payment.merchantTradeNos]
        .reverse()
        .map((merchantTradeNo) => ({ payment, merchantTradeNo })),
    )
    .slice(0, MAX_QUERIES);
  for (const { payment, merchantTradeNo } of recent) {
    const result = await queryTradeInfo(merchantTradeNo, config);
    if (result?.TradeStatus !== "1") continue;
    // * QueryTradeInfo reports TradeStatus; apply it as a paid notification
    const outcome = await applyEcpayResult({
      params: { ...result, RtnCode: "1", RtnMsg: "QueryTradeInfo" },
      merchantId: config.merchantId,
      allowSimulatedPayment: false,
    });
    if (outcome === "paid") {
      await Promise.all([
        sendListingFeePaidEmail(payment.id),
        sendListingFeePurchaseEvent(payment.id),
      ]);
    }
    return NextResponse.json({
      outcome,
      paymentId: payment.id,
      paymentType: result.PaymentType ?? "",
    });
  }
  return NextResponse.json({ outcome: "not_paid", checked: recent.length });
}
