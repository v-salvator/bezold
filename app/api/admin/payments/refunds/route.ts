import { NextRequest, NextResponse } from "next/server";
import { verifyAdminToken } from "@/lib/verifyAdminToken";
import {
  deleteRefund,
  findPaymentsForStore,
  recordRefund,
} from "@/firebase/serverUtils/payment";
import { paidOrders, type PaymentOrderRow } from "@/utils/paymentRefund";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };

const isId = (value: unknown): value is string =>
  typeof value === "string" && value !== "";

// * audit trail, like the store export: who did what to which order, never
// * the note
const logRefund = (entry: {
  action: "record" | "delete";
  adminUid: string;
  paymentId: string;
  merchantTradeNo: string;
  amount: number;
}) => console.info(JSON.stringify({ event: "admin_payment_refund", ...entry }));

// * GET ?storeId=… → the listing's paid ECPay orders and their refunds
export async function GET(request: NextRequest) {
  const { error } = await verifyAdminToken(request);
  if (error) return error;

  const storeId = request.nextUrl.searchParams.get("storeId");
  if (!isId(storeId)) {
    return NextResponse.json({ error: "invalid_field" }, { status: 400 });
  }
  try {
    const orders: PaymentOrderRow[] = (
      await findPaymentsForStore(storeId)
    ).flatMap((payment) =>
      paidOrders(payment).map((order) => ({
        ...order,
        paymentId: payment.id,
        paymentDate: payment.paymentDate ?? "",
      })),
    );
    return NextResponse.json({ orders }, { headers: NO_STORE });
  } catch (err) {
    console.error("Failed to load payment orders", err);
    return NextResponse.json(
      { error: "Failed to load payment orders" },
      { status: 500 },
    );
  }
}

// * POST { paymentId, merchantTradeNo, amount, refundedOn, note } → record or
// * replace that order's refund. Moves no money.
export async function POST(request: NextRequest) {
  const { decoded, error } = await verifyAdminToken(request);
  if (error) return error;

  const body = await request.json().catch(() => null);
  if (!isId(body?.paymentId) || !isId(body?.merchantTradeNo)) {
    return NextResponse.json({ error: "invalid_field" }, { status: 400 });
  }
  const input = {
    merchantTradeNo: body.merchantTradeNo as string,
    amount: body.amount,
    refundedOn: body.refundedOn,
    note: typeof body.note === "string" ? body.note.trim() : (body.note ?? ""),
  };
  try {
    const result = await recordRefund({
      paymentId: body.paymentId,
      input,
      adminUid: decoded.uid,
      now: new Date(),
    });
    if (result === "not_found") {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }
    if (result) {
      return NextResponse.json({ error: result }, { status: 400 });
    }
    logRefund({
      action: "record",
      adminUid: decoded.uid,
      paymentId: body.paymentId,
      merchantTradeNo: input.merchantTradeNo,
      amount: input.amount as number,
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Failed to record refund", err);
    return NextResponse.json(
      { error: "Failed to record refund" },
      { status: 500 },
    );
  }
}

// * DELETE { paymentId, merchantTradeNo } → remove that order's refund record
export async function DELETE(request: NextRequest) {
  const { decoded, error } = await verifyAdminToken(request);
  if (error) return error;

  const body = await request.json().catch(() => null);
  if (!isId(body?.paymentId) || !isId(body?.merchantTradeNo)) {
    return NextResponse.json({ error: "invalid_field" }, { status: 400 });
  }
  try {
    const result = await deleteRefund(body.paymentId, body.merchantTradeNo);
    if (result === "not_found") {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }
    logRefund({
      action: "delete",
      adminUid: decoded.uid,
      paymentId: body.paymentId,
      merchantTradeNo: body.merchantTradeNo,
      amount: result.amount,
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Failed to delete refund", err);
    return NextResponse.json(
      { error: "Failed to delete refund" },
      { status: 500 },
    );
  }
}
