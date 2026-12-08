import { NextRequest, NextResponse } from "next/server";
import { getEcpayConfig } from "@/lib/ecpay/config";
import { parseSignedForm } from "@/lib/ecpay/aio";
import { applyEcpayResult } from "@/firebase/serverUtils/payment";
import { isDevEnvironment } from "@/lib/followUp/delivery";
import { sendListingFeePaidEmail } from "@/lib/payment/paidEmail";
import { sendListingFeePurchaseEvent } from "@/lib/payment/purchaseEvent";

// * ECPay wants exactly "1|OK" as plain text with HTTP 200, or it resends
// * the notification up to 4 times (5–15 minutes apart)
const reply = (body: string, status = 200) =>
  new NextResponse(body, {
    status,
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });

// * ReturnURL and PaymentInfoURL: verify the signature, then apply the
// * result. A thrown error answers 500, so ECPay tries again later.
export const handleEcpayCallback = async (request: NextRequest) => {
  const config = getEcpayConfig();
  const params = parseSignedForm(await request.text(), config);
  if (!params) return reply("0|CheckMacValue error", 400);

  const outcome = await applyEcpayResult({
    params,
    merchantId: config.merchantId,
    // * ECPay's backend 模擬付款 is only a real payment on stage
    allowSimulatedPayment: isDevEnvironment(),
  });
  if (outcome === "paid" && params.CustomField1) {
    // * both never throw; side by side to stay well inside ECPay's 10 s
    await Promise.all([
      sendListingFeePaidEmail(params.CustomField1),
      sendListingFeePurchaseEvent(params.CustomField1),
    ]);
  }
  if (outcome === "unknown_trade" || outcome === "rejected") {
    console.error(
      `[ecpay] ${outcome}: ${params.MerchantTradeNo} RtnCode=${params.RtnCode}`,
    );
  }
  if (outcome === "duplicate_paid") {
    console.error(
      `[ecpay] duplicate payment to refund: ${params.MerchantTradeNo}`,
    );
  }
  return reply("1|OK");
};
