import { NextResponse } from "next/server";
import QRCode from "qrcode";
import { getPaymentById } from "@/firebase/serverUtils/payment";
import { getEcpayConfig } from "@/lib/ecpay/config";

export const dynamic = "force-dynamic";

// * PNG QR of a listing's /pay link, for the reminder email (Gmail won't show
// * data: images) — the link itself is the only thing it reveals
export async function GET(
  _request: Request,
  { params }: { params: { paymentId: string } },
) {
  const payment = await getPaymentById(params.paymentId);
  if (!payment) return new NextResponse("Not found", { status: 404 });

  const { publicBaseUrl } = getEcpayConfig();
  const png = await QRCode.toBuffer(`${publicBaseUrl}/pay/${payment.id}`, {
    type: "png",
    width: 360,
    margin: 2,
    errorCorrectionLevel: "M",
  });
  return new NextResponse(new Uint8Array(png), {
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "public, max-age=86400",
    },
  });
}
