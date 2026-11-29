import { NextRequest } from "next/server";
import { handleEcpayCallback } from "@/lib/payment/ecpayCallback";

export const dynamic = "force-dynamic";

// * ECPay PaymentInfoURL — ATM account or 超商 code issued, not paid yet
export async function POST(request: NextRequest) {
  return handleEcpayCallback(request);
}
