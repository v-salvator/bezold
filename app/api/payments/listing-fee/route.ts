import { NextRequest, NextResponse } from "next/server";
import { verifyUserToken } from "@/lib/verifyUserToken";
import { getRawStoreById } from "@/firebase/serverUtils/store";
import { getOrCreateListingFeePayment } from "@/firebase/serverUtils/payment";
import { getEcpayConfig } from "@/lib/ecpay/config";
import { listingFeeBlocker } from "@/utils/payment";

export const dynamic = "force-dynamic";

// * start (or resume) the 刊登費 checkout for one of the caller's listings.
// * Returns the payment id and the /pay link the browser, QR and emails use.
export async function POST(request: NextRequest) {
  const { decoded, error } = await verifyUserToken(request);
  if (error) return error;

  const body = await request.json().catch(() => null);
  const storeId = body?.storeId;
  if (typeof storeId !== "string" || storeId === "") {
    return NextResponse.json({ error: "invalid_field" }, { status: 400 });
  }

  const store = await getRawStoreById(storeId);
  if (!store || store.user !== decoded.uid) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  const blocker = listingFeeBlocker(store);
  if (blocker) {
    return NextResponse.json({ error: blocker }, { status: 422 });
  }

  const paymentId = await getOrCreateListingFeePayment(store, decoded.uid);
  const { publicBaseUrl } = getEcpayConfig();
  return NextResponse.json({
    paymentId,
    payUrl: `${publicBaseUrl}/pay/${paymentId}`,
  });
}
