import { NextRequest, NextResponse } from "next/server";
import { recordCheckoutClient } from "@/firebase/serverUtils/payment";
import {
  clientIdFromGaCookie,
  isValidClientId,
  isValidSessionId,
} from "@/lib/analytics/measurementProtocol";

export const dynamic = "force-dynamic";

const badRequest = () =>
  NextResponse.json({ error: "invalid_field" }, { status: 400 });

// * /pay beacons the browser's GA IDs here just before it posts to ECPay.
// * No sign-in: a phone that scanned the QR may not be signed in, and the
// * payment id is the unguessable link the seller already holds. It only
// * stores analytics IDs for one of this payment's own trade numbers.
export async function POST(
  request: NextRequest,
  { params }: { params: { paymentId: string } },
) {
  const body = await request
    .text()
    .then((text) => JSON.parse(text))
    .catch(() => null);
  const { merchantTradeNo, sessionId } = body ?? {};
  // * the beacon is same-origin, so it carries the _ga cookie
  const clientId =
    clientIdFromGaCookie(request.cookies.get("_ga")?.value) ?? body?.clientId;
  if (
    typeof merchantTradeNo !== "string" ||
    !/^[A-Za-z0-9]{1,20}$/.test(merchantTradeNo) ||
    !isValidClientId(clientId) ||
    (sessionId !== undefined && !isValidSessionId(sessionId))
  ) {
    return badRequest();
  }

  const recorded = await recordCheckoutClient(
    params.paymentId,
    merchantTradeNo,
    { clientId, sessionId },
  );
  if (!recorded) return badRequest();
  return new NextResponse(null, { status: 204 });
}
