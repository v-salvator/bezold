import { db } from "@/firebase/server";
import {
  LISTING_TYPE,
  Store,
  STORE_CATEGORY,
  STORE_STATUS,
  STORE_TAG,
  type StoreStatus,
} from "@/types";
import { getImagesByPath } from "./image";
import { getUserById, getUsersByIds, timestampToDate } from "./user";
import { COLLECTIONS } from "@/firebase/constants";
import { isDigitalAsset } from "@/utils/store";
import { pickRelatedStores } from "@/utils/relatedStores";
import { shouldFilterCityInMemory } from "@/utils/storeQuery";
import { listingFeeDates } from "@/utils/payment";

const COLLECTION = COLLECTIONS.STORE;

// * follow-up and 刊登費 Timestamps → Date, only when present. A raw Timestamp can't be
// * passed from a server component to a client component.
const followUpDates = (storeData: FirebaseFirestore.DocumentData) => ({
  ...(storeData.approvedTime && {
    approvedTime: storeData.approvedTime.toDate(),
  }),
  ...(storeData.soldTime && { soldTime: storeData.soldTime.toDate() }),
  ...listingFeeDates(storeData),
});

// * shared shape mapping — Firestore Timestamps → Date, doc id folded in.
// * Raw doc: images stay Storage paths, userInfo is not joined.
export const mapStoreDoc = (
  doc: FirebaseFirestore.DocumentSnapshot<FirebaseFirestore.DocumentData>,
): Store => {
  const storeData = doc.data()!;
  return {
    id: doc.id,
    ...storeData,
    createTime: storeData.createTime.toDate(),
    updateTime: storeData.updateTime.toDate(),
    ...followUpDates(storeData),
  } as Store;
};

// * the stored doc only — no image signing, no seller join. Server-side checks.
export const getRawStoreById = async (storeId: string) => {
  const snapshot = await db.collection(COLLECTION).doc(storeId).get();
  return snapshot.exists ? mapStoreDoc(snapshot) : null;
};

// * which of these store ids have no doc any more (deleted listings), in one
// * batched read
export const findMissingStoreIds = async (storeIds: string[]) => {
  if (!storeIds.length) return [];
  const snapshots = await db.getAll(
    ...storeIds.map((storeId) => db.collection(COLLECTION).doc(storeId)),
  );
  return snapshots
    .filter((snapshot) => !snapshot.exists)
    .map((snapshot) => snapshot.id);
};

const mapDocsToStores = (
  snapshot: FirebaseFirestore.QuerySnapshot<FirebaseFirestore.DocumentData>,
): Store[] => snapshot.docs.map(mapStoreDoc);

// * physical lists skip digital assets in memory — `where("listingType", "!=",
// * "digital")` would also drop every legacy doc that has no listingType.
// * Always filter before slicing so digital assets don't eat the count.
const physicalOnly = (stores: Store[]): Store[] =>
  stores.filter((store) => !isDigitalAsset(store));

// * resolve raw Storage paths to visible download URLs, mutating in place.
// * coverOnly: list cards only show images[0], so skip resolving (and
// * serializing) the rest — store.images becomes [coverUrl]
export const resolveStoreImages = async (
  stores: Store[],
  { coverOnly = false }: { coverOnly?: boolean } = {},
): Promise<Store[]> => {
  await Promise.all(
    stores.map(async (store) => {
      if (store?.images?.length > 0) {
        const imagePaths = coverOnly ? store.images.slice(0, 1) : store.images;
        store.images = await getImagesByPath(imagePaths);
      }
    }),
  );
  return stores;
};

// Store related

interface GetStoresOptions {
  // * public pages pass the statuses they may show; admin passes nothing
  statuses?: StoreStatus[];
  // * public lists only need the cover image
  coverOnly?: boolean;
}

// * the store-list query without image signing, so callers that show only a
// * few of the matches (related stores, one store-list page) sign just those
export const queryStores = async (
  searchObj: Record<string, string>,
  statuses?: StoreStatus[],
): Promise<Store[]> => {
  const storesRef = db.collection(COLLECTION);

  // * default search object to reduce the firestore compound index
  const defaultSearchObj = {
    category: "all",
    amountMin: 0,
  };
  const mergedSearchObj = { ...defaultSearchObj, ...searchObj };

  // * multi-select — "city" is a comma-separated list of city names
  const cityList = (searchObj?.city ?? "").split(",").filter(Boolean);
  const allCategories = Object.values(STORE_CATEGORY);
  const filterCityInMemory = shouldFilterCityInMemory(
    cityList.length,
    mergedSearchObj.category === "all" ? allCategories.length : 1,
  );

  const storesWithQueryRef = Object.entries(mergedSearchObj).reduce(
    (ref, [searchObjKey, searchValue]) => {
      switch (searchObjKey) {
        case "city": {
          // * `in` reuses the same composite index as `==`
          if (cityList.length === 0 || filterCityInMemory) return ref;
          return ref.where("city", "in", cityList);
        }
        // case "district":
        //   if (searchValue === "all") return ref.where("district", "in", []);
        //   return ref.where("district", "==", searchValue);
        case "tag":
          if (searchValue === "all") return ref;
          return ref.where("tags", "array-contains", searchValue);
        case "amountMin":
          return ref.where(
            "price",
            ">=",
            parseInt(searchValue as string) * 10000,
          );
        case "amountMax":
          if (searchValue === "Infinity") return ref;
          return ref.where(
            "price",
            "<=",
            parseInt(searchValue as string) * 10000,
          );
        case "category":
          if (searchValue === "all")
            return ref.where("category", "in", allCategories);
          return ref.where("category", "==", searchValue);
        default:
          return ref;
      }
    },
    storesRef as FirebaseFirestore.Query<FirebaseFirestore.DocumentData>,
  );
  const snapshot = await storesWithQueryRef.orderBy("createTime", "desc").get();

  // * filter in memory — an extra `where` would need a new composite index —
  // * and before signing images, so hidden stores cost nothing
  return physicalOnly(mapDocsToStores(snapshot)).filter(
    (store) =>
      (!statuses || (!!store.status && statuses.includes(store.status))) &&
      (!filterCityInMemory || (!!store.city && cityList.includes(store.city))),
  );
};

export const getStores = async (
  searchObj: Record<string, string>,
  { statuses, coverOnly }: GetStoresOptions = {},
) => resolveStoreImages(await queryStores(searchObj, statuses), { coverOnly });

const RELATED_STORES_LIMIT = 6;

// * "你可能也有興趣" on the store page: approved physical listings in the same
// * city, topped up with the same category. Both queries reuse store-list
// * indexes; the category one only runs when the city can't fill the section.
export const getRelatedStores = async (
  store: Pick<Store, "id" | "city" | "category">,
) => {
  const approved = [STORE_STATUS.APPROVED];
  const sameCity = store.city
    ? await queryStores({ city: store.city }, approved)
    : [];
  // * +1: the current store may be in the city list
  const cityFillsSection = sameCity.length >= RELATED_STORES_LIMIT + 1;
  const sameCategory =
    store.category && !cityFillsSection
      ? await queryStores({ category: store.category }, approved)
      : [];

  const relatedStores = pickRelatedStores({
    currentStoreId: store.id,
    sameCity,
    sameCategory,
    limit: RELATED_STORES_LIMIT,
  });
  return resolveStoreImages(relatedStores, { coverOnly: true });
};

export const getStoreById = async (storeId: string) => {
  const storeRef = db.collection(COLLECTION).doc(storeId);
  const doc = await storeRef.get();
  if (!doc.exists) {
    return null;
  } else {
    const storeData = doc.data();
    // * every caller is public (store page + its metadata, /api/stores/[id]),
    // * so digital-asset photos stay unsigned — admin reads them client-side
    const images = isDigitalAsset(storeData as Store)
      ? []
      : await getImagesByPath(storeData!.images);

    let userData = undefined;
    if (storeData?.user) {
      userData = await getUserById(storeData!.user);
    }

    const store = {
      id: doc.id,
      ...storeData,
      createTime: storeData!.createTime.toDate(),
      updateTime: storeData!.updateTime.toDate(),
      ...followUpDates(storeData!),
      images: images,
      userInfo: userData,
    } as Store;
    return store;
  }
};

export const getHighlightedStores = async () => {
  const storesRef = db.collection(COLLECTION);

  const snapshot = await storesRef
    .where("tags", "array-contains", STORE_TAG.RECOMMENDED)
    .orderBy("createTime", "desc")
    .get();

  // * limit to 9 approved stores — filter before slicing so unapproved
  // * stores don't eat into the displayed count
  const approvedStores = physicalOnly(mapDocsToStores(snapshot))
    .filter((store) => store.status === STORE_STATUS.APPROVED)
    .slice(0, 9);

  return resolveStoreImages(approvedStores, { coverOnly: true });
};

export const getEmergencyStores = async () => {
  const storesRef = db.collection(COLLECTION);

  const snapshot = await storesRef
    .where("tags", "array-contains", STORE_TAG.EMERGENCY)
    .orderBy("createTime", "desc")
    .get();

  // * limit to 9 approved stores — filter before slicing so unapproved
  // * stores don't eat into the displayed count
  const approvedStores = physicalOnly(mapDocsToStores(snapshot))
    .filter((store) => store.status === STORE_STATUS.APPROVED)
    .slice(0, 9);

  return resolveStoreImages(approvedStores, { coverOnly: true });
};

export const getSoldStores = async () => {
  const storesRef = db.collection(COLLECTION);

  // * single-field equality query — no composite index needed; sort in memory
  const snapshot = await storesRef
    .where("status", "==", STORE_STATUS.SOLD)
    .get();

  // * newest transfers first — updateTime records when the status flipped to
  // * sold (via updateStoreStatus), unlike createTime which is the listing date.
  // * No photos on the 已頂讓 tickets, so no signed URLs either.
  return physicalOnly(mapDocsToStores(snapshot))
    .sort((a, b) => b.updateTime.getTime() - a.updateTime.getTime())
    .slice(0, 9)
    .map((store) => ({ ...store, images: [] }));
};

// * physical stores that are live or sold — the home description's
// * 「N 間真實刊登」. Two count() aggregations instead of reading every doc:
// * legacy docs have no listingType, so physical = all − digital. The digital
// * count shares getDigitalAssets' listingType + status index.
export interface SiteStats {
  physicalListings: number; // * 店面刊登 (listed or sold)
  digitalAssets: number;
  cities: number; // * 覆蓋縣市
  sold: number; // * 已頂讓
}

// * the 「關於 Bezold」 numbers in payment emails; null if Firestore fails,
// * and the email leaves the card out rather than failing
export const getSiteStats = async (): Promise<SiteStats | null> => {
  try {
    const snapshot = await db
      .collection(COLLECTION)
      .where("status", "in", [STORE_STATUS.APPROVED, STORE_STATUS.SOLD])
      .select("status", "city", "listingType")
      .get();
    const cities = new Set<string>();
    const stats: SiteStats = {
      physicalListings: 0,
      digitalAssets: 0,
      cities: 0,
      sold: 0,
    };
    for (const doc of snapshot.docs) {
      if (doc.get("listingType") === LISTING_TYPE.DIGITAL) {
        stats.digitalAssets += 1;
      } else {
        stats.physicalListings += 1;
        const city = doc.get("city");
        if (city) cities.add(city);
      }
      if (doc.get("status") === STORE_STATUS.SOLD) stats.sold += 1;
    }
    return { ...stats, cities: cities.size };
  } catch (error) {
    console.error("getSiteStats failed", error);
    return null;
  }
};

export const countListedPhysicalStores = async (): Promise<number | null> => {
  const listedStatuses = [STORE_STATUS.APPROVED, STORE_STATUS.SOLD];
  try {
    const listedRef = db
      .collection(COLLECTION)
      .where("status", "in", listedStatuses);
    const [allSnapshot, digitalSnapshot] = await Promise.all([
      listedRef.count().get(),
      listedRef.where("listingType", "==", LISTING_TYPE.DIGITAL).count().get(),
    ]);
    return allSnapshot.data().count - digitalSnapshot.data().count;
  } catch (error) {
    // * callers fall back to copy without a number, never a 500
    console.error("countListedPhysicalStores failed", error);
    return null;
  }
};

interface GetDigitalAssetsOptions {
  statuses: StoreStatus[];
  limit?: number;
}

// * status is part of the query so hidden (pending / draft / rejected) assets
// * are never read. Needs the composite index listingType ASC, status ASC,
// * createTime DESC (firestore.indexes.json) — `==` and `in` share it.
export const getDigitalAssets = async ({
  statuses,
  limit,
}: GetDigitalAssetsOptions): Promise<Store[]> => {
  try {
    const digitalRef = db
      .collection(COLLECTION)
      .where("listingType", "==", LISTING_TYPE.DIGITAL);
    const statusRef =
      statuses.length === 1
        ? digitalRef.where("status", "==", statuses[0])
        : digitalRef.where("status", "in", statuses);
    const orderedRef = statusRef.orderBy("createTime", "desc");
    const snapshot = await (limit ? orderedRef.limit(limit) : orderedRef).get();

    // * digital-asset photos are for Bezold review only — never sign a public
    // * URL for them; cards fall back to their no-photo style
    return mapDocsToStores(snapshot).map((store) => ({ ...store, images: [] }));
  } catch (error) {
    // * e.g. index not built yet — callers render their empty state, not a 500
    console.error("getDigitalAssets failed", error);
    return [];
  }
};

// TODO: create store

// * createTime desc, id as the tie-breaker; a store missing createTime sorts last
const newestFirst = (left: Store, right: Store) => {
  const timeDifference =
    (right.createTime?.getTime() ?? 0) - (left.createTime?.getTime() ?? 0);
  return timeDifference || left.id.localeCompare(right.id);
};

// * admin CSV export (#99): every store except drafts, physical and digital,
// * with its seller joined in one batched read. Images stay raw paths. No
// * orderBy — it would silently drop any doc missing createTime.
export const getStoresForExport = async (): Promise<Store[]> => {
  const snapshot = await db.collection(COLLECTION).get();
  const stores = snapshot.docs
    .map((doc) => {
      const storeData = doc.data();
      return {
        id: doc.id,
        ...storeData,
        createTime: timestampToDate(storeData.createTime),
        updateTime: timestampToDate(storeData.updateTime),
      } as Store;
    })
    .filter((store) => store.status !== STORE_STATUS.DRAFT);

  const sellerIds = Array.from(
    new Set(stores.flatMap((store) => (store.user ? [store.user] : []))),
  );
  const sellers = await getUsersByIds(sellerIds);

  return stores
    .map((store) => ({
      ...store,
      userInfo: store.user ? sellers.get(store.user) : undefined,
    }))
    .sort(newestFirst);
};
