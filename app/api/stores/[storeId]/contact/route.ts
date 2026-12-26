import { NextRequest, NextResponse } from "next/server";
import { getStoreById } from "@/firebase/serverUtils";
import { verifyUserToken } from "@/lib/verifyUserToken";
import { memberContact } from "@/utils/storeContact";

interface ContactProps {
  params: { storeId: string };
}

// Seller contact details (and a digital asset's link) are stripped from the
// public store payload, so this is the only way to read them. Any signed-in
// member with a verified email may call it — the gate is "has a verified
// account", not "is an admin". memberContact() decides what each listing gives.
export async function GET(req: NextRequest, { params }: ContactProps) {
  const { error } = await verifyUserToken(req);
  if (error) return error;

  const store = await getStoreById(params.storeId);
  if (!store) {
    return NextResponse.json({ error: "Store not found" }, { status: 404 });
  }

  return NextResponse.json(memberContact(store));
}
