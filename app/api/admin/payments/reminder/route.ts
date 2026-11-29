import { NextRequest, NextResponse } from "next/server";
import { verifyAdminToken } from "@/lib/verifyAdminToken";
import { getRawStoreById } from "@/firebase/serverUtils/store";
import { sendListingFeeReminder } from "@/lib/payment/reminder";
import { isListingFeeReminderEligible } from "@/utils/payment";

export const dynamic = "force-dynamic";

// * 寄送付款提醒 { storeId }: an admin sends the 未付款提醒信 now
export async function POST(request: NextRequest) {
  const { error } = await verifyAdminToken(request);
  if (error) return error;

  const body = await request.json().catch(() => null);
  if (typeof body?.storeId !== "string" || body.storeId === "") {
    return NextResponse.json({ error: "invalid_field" }, { status: 400 });
  }
  const store = await getRawStoreById(body.storeId);
  if (!store) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  if (!isListingFeeReminderEligible(store)) {
    return NextResponse.json({ error: "not_eligible" }, { status: 422 });
  }

  const result = await sendListingFeeReminder(store, { automatic: false });
  return NextResponse.json(
    { result },
    { status: result === "sent" ? 200 : 502 },
  );
}
