import { getHighlightedStores } from "@/firebase/serverUtils";
import { omitSellerContact } from "@/utils/store";

export async function GET() {
  // * query data from firebase
  const mockStoresByDB = await getHighlightedStores();

  // * public endpoint: same stripping as the store page
  return Response.json({ data: mockStoresByDB.map(omitSellerContact) });
}
