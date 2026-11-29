import { NextRequest } from "next/server";
import { handleEcpayCallback } from "@/lib/payment/ecpayCallback";

export const dynamic = "force-dynamic";

// * ECPay ReturnURL — server-to-server payment result
export async function POST(request: NextRequest) {
  return handleEcpayCallback(request);
}
