import { after, before, beforeEach, describe, it } from "node:test";
import { assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import type { RulesTestEnvironment } from "@firebase/rules-unit-testing";
import {
  addDoc,
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  Timestamp,
  updateDoc,
  where,
} from "firebase/firestore";
import {
  actors,
  createTestEnvironment,
  resetEmulators,
  seed,
  storeDoc,
  STORE_COLLECTIONS,
  UID,
} from "./helpers.ts";

let env: RulesTestEnvironment;

before(async () => {
  env = await createTestEnvironment();
});

after(async () => {
  await env.cleanup();
});

beforeEach(async () => {
  await resetEmulators(env);
});

// * exactly what SellForm hands createStoreDoc (after storeConverter): the raw
// * form strings are spread in first, so empty optional fields stay as ""
const sellFormPayload = (overrides: Record<string, unknown> = {}) => ({
  storeName: "新刊登咖啡店",
  city: "TAIPEI",
  district: "信義區",
  location: "松仁路",
  description: "賣家刊登",
  price: 300000,
  priceNegotiable: true,
  category: "RESTAURANT",
  areaPing: "",
  monthlyRent: 45000,
  equipment: "partial",
  tags: [],
  currency: "TWD",
  user: UID.seller,
  images: [],
  status: "pending",
  acquisitionSource: "threads",
  acquisitionSourceOther: "",
  createTime: serverTimestamp(),
  updateTime: serverTimestamp(),
  ...overrides,
});

for (const collectionName of STORE_COLLECTIONS) {
  const storePath = `${collectionName}/store1`;

  describe(`${collectionName} read`, () => {
    it("the owner can get their store", async () => {
      await seed(env, storePath, storeDoc());
      const { seller } = actors(env);
      await assertSucceeds(getDoc(doc(seller.firestore(), storePath)));
    });

    // * getStoresByUserId on /my-listings
    it("the owner can run the my-listings query", async () => {
      await seed(env, storePath, storeDoc());
      await seed(env, `${collectionName}/store2`, storeDoc({ status: "sold" }));
      const { seller } = actors(env);
      await assertSucceeds(
        getDocs(
          query(
            collection(seller.firestore(), collectionName),
            where("user", "==", UID.seller),
            orderBy("createTime", "desc"),
          ),
        ),
      );
    });

    it("another seller cannot get the store", async () => {
      await seed(env, storePath, storeDoc());
      const { otherSeller } = actors(env);
      await assertFails(getDoc(doc(otherSeller.firestore(), storePath)));
    });

    it("another seller cannot query someone else's stores", async () => {
      await seed(env, storePath, storeDoc());
      const { otherSeller } = actors(env);
      await assertFails(
        getDocs(
          query(
            collection(otherSeller.firestore(), collectionName),
            where("user", "==", UID.seller),
          ),
        ),
      );
    });

    it("a signed-in user cannot list every store", async () => {
      await seed(env, storePath, storeDoc());
      const { seller } = actors(env);
      await assertFails(
        getDocs(collection(seller.firestore(), collectionName)),
      );
    });

    // * admin store list / drafts / analytics → getStores()
    it("an admin can get and list every store", async () => {
      await seed(env, storePath, storeDoc());
      await seed(
        env,
        `${collectionName}/draft1`,
        storeDoc({ status: "draft" }),
      );
      const adminDb = actors(env).admin.firestore();
      await assertSucceeds(getDoc(doc(adminDb, storePath)));
      await assertSucceeds(
        getDocs(
          query(
            collection(adminDb, collectionName),
            orderBy("createTime", "desc"),
          ),
        ),
      );
    });
  });

  describe(`${collectionName} create`, () => {
    it("a seller can submit the /sell form", async () => {
      const { seller } = actors(env);
      await assertSucceeds(
        addDoc(
          collection(seller.firestore(), collectionName),
          sellFormPayload(),
        ),
      );
    });

    it("a seller can submit with every optional field filled", async () => {
      const { seller } = actors(env);
      await assertSucceeds(
        addDoc(
          collection(seller.firestore(), collectionName),
          sellFormPayload({ areaPing: 25, equipment: "all" }),
        ),
      );
    });

    it("a seller can list a 美業 store", async () => {
      const { seller } = actors(env);
      await assertSucceeds(
        addDoc(
          collection(seller.firestore(), collectionName),
          sellFormPayload({ category: "BEAUTY" }),
        ),
      );
    });

    it("a seller can answer 其他 with their own text", async () => {
      const { seller } = actors(env);
      await assertSucceeds(
        addDoc(
          collection(seller.firestore(), collectionName),
          sellFormPayload({
            acquisitionSource: "other",
            acquisitionSourceOther: "x".repeat(100),
          }),
        ),
      );
    });

    // * a /sell page cached from before the question existed
    it("a seller can submit without the source question", async () => {
      const {
        acquisitionSource: _acquisitionSource,
        acquisitionSourceOther: _acquisitionSourceOther,
        ...withoutSource
      } = sellFormPayload();
      const { seller } = actors(env);
      await assertSucceeds(
        addDoc(collection(seller.firestore(), collectionName), withoutSource),
      );
    });

    const deniedPayloads: [string, Record<string, unknown>][] = [
      ["an approved listing", { status: "approved" }],
      ["a draft", { status: "draft" }],
      ["admin tags", { tags: ["RECOMMENDED"] }],
      ["pre-filled images", { images: [`${collectionName}/x/1.webp`] }],
      ["someone else as the owner", { user: UID.otherSeller }],
      ["no owner", { user: null }],
      ["an extra field", { featured: true }],
      // * 刊登費 is written only by the Admin SDK (ECPay callbacks) or admins
      ["a paid listing fee", { listingFee: { status: "paid" } }],
      [
        "a 熱門加速包 record",
        { acceleration: { plan: "hot", source: "bundle", paymentId: "pay1" } },
      ],
      // * 跑馬燈 days are switched on by admins only
      ["a 跑馬燈 record", { marquee: { plan: "hot" } }],
      ["an unknown source", { acquisitionSource: "tiktok" }],
      ["a non-string source", { acquisitionSource: 1 }],
      [
        "a 101-character 其他 text",
        { acquisitionSource: "other", acquisitionSourceOther: "x".repeat(101) },
      ],
      ["a non-string 其他 text", { acquisitionSourceOther: 1 }],
      [
        "a backdated createTime",
        { createTime: Timestamp.fromDate(new Date("2020-01-01")) },
      ],
    ];
    for (const [label, overrides] of deniedPayloads) {
      it(`a seller cannot create ${label}`, async () => {
        const { seller } = actors(env);
        await assertFails(
          addDoc(
            collection(seller.firestore(), collectionName),
            sellFormPayload(overrides),
          ),
        );
      });
    }

    it("an anonymous visitor cannot create a store", async () => {
      const { anonymous } = actors(env);
      await assertFails(
        addDoc(
          collection(anonymous.firestore(), collectionName),
          sellFormPayload({ user: null }),
        ),
      );
    });

    // * admin StoreBaseForm → createStoreDoc, any status/tags
    it("an admin can create any store", async () => {
      const { admin } = actors(env);
      await assertSucceeds(
        addDoc(collection(admin.firestore(), collectionName), {
          ...sellFormPayload({ user: "bossUserDocId" }),
          status: "approved",
          tags: ["RECOMMENDED"],
        }),
      );
    });
  });

  describe(`${collectionName} delete`, () => {
    it("the owner cannot delete their store", async () => {
      await seed(env, storePath, storeDoc());
      const { seller } = actors(env);
      await assertFails(deleteDoc(doc(seller.firestore(), storePath)));
    });

    it("an admin can delete a store", async () => {
      await seed(env, storePath, storeDoc());
      const { admin } = actors(env);
      await assertSucceeds(deleteDoc(doc(admin.firestore(), storePath)));
    });
  });
}

// * EditListingForm handleSubmit → editStoreById (before the optional status)
const editFormPayload = () => ({
  storeName: "改過的店名",
  city: "TAIPEI",
  district: "中山區",
  location: "南京東路",
  description: "賣家更新描述",
  price: 280000,
  priceNegotiable: false,
  category: "RESTAURANT",
  areaPing: 18,
  monthlyRent: 52000,
  equipment: "all",
  updateTime: serverTimestamp(),
});

const statusChange = (status: string) => ({
  status,
  updateTime: serverTimestamp(),
});

for (const collectionName of STORE_COLLECTIONS) {
  const storePath = `${collectionName}/store1`;
  const imagePath = `${collectionName}/store1/photo-a1b2c3.webp`;

  describe(`${collectionName} update — owner`, () => {
    for (const status of ["pending", "approved", "rejected"]) {
      it(`can edit the form on a ${status} listing`, async () => {
        await seed(env, storePath, storeDoc({ status }));
        const { seller } = actors(env);
        await assertSucceeds(
          updateDoc(doc(seller.firestore(), storePath), {
            ...editFormPayload(),
            ...(status === "pending" ? {} : { status: "pending" }),
          }),
        );
      });

      // * uploadStoreImageByFile / delateStoreImage
      it(`can add and remove photos on a ${status} listing`, async () => {
        await seed(env, storePath, storeDoc({ status, images: [imagePath] }));
        const sellerDb = actors(env).seller.firestore();
        await assertSucceeds(
          updateDoc(doc(sellerDb, storePath), {
            images: arrayUnion(`${collectionName}/store1/photo-d4e5f6.webp`),
            updateTime: serverTimestamp(),
          }),
        );
        await assertSucceeds(
          updateDoc(doc(sellerDb, storePath), {
            images: arrayRemove(imagePath),
            updateTime: serverTimestamp(),
          }),
        );
      });
    }

    // * updateStoreStatus: re-review after edits, ListingCard 標示為已頂讓
    const allowedTransitions: [string, string][] = [
      ["approved", "pending"],
      ["rejected", "pending"],
      ["pending", "sold"],
      ["approved", "sold"],
    ];
    for (const [from, to] of allowedTransitions) {
      it(`can move ${from} → ${to}`, async () => {
        await seed(env, storePath, storeDoc({ status: from }));
        const { seller } = actors(env);
        await assertSucceeds(
          updateDoc(doc(seller.firestore(), storePath), statusChange(to)),
        );
      });
    }

    it("treats a listing with no status as pending", async () => {
      const { status, ...legacyStore } = storeDoc();
      await seed(env, storePath, legacyStore);
      const { seller } = actors(env);
      await assertSucceeds(
        updateDoc(doc(seller.firestore(), storePath), statusChange("sold")),
      );
    });

    const deniedTransitions: [string, string][] = [
      ["pending", "approved"],
      ["rejected", "approved"],
      ["rejected", "sold"],
      ["sold", "pending"],
      ["sold", "approved"],
      ["draft", "pending"],
      ["pending", "draft"],
      ["pending", "rejected"],
    ];
    for (const [from, to] of deniedTransitions) {
      it(`cannot move ${from} → ${to}`, async () => {
        await seed(env, storePath, storeDoc({ status: from }));
        const { seller } = actors(env);
        await assertFails(
          updateDoc(doc(seller.firestore(), storePath), statusChange(to)),
        );
      });
    }

    for (const status of ["draft", "sold"]) {
      it(`cannot edit a ${status} listing`, async () => {
        await seed(env, storePath, storeDoc({ status }));
        const sellerDb = actors(env).seller.firestore();
        await assertFails(
          updateDoc(doc(sellerDb, storePath), editFormPayload()),
        );
        await assertFails(
          updateDoc(doc(sellerDb, storePath), {
            images: arrayUnion(imagePath),
            updateTime: serverTimestamp(),
          }),
        );
      });
    }

    const protectedFields: [string, unknown][] = [
      ["user", UID.otherSeller],
      ["tags", ["RECOMMENDED"]],
      ["createTime", Timestamp.fromDate(new Date("2020-01-01"))],
      ["currency", "USD"],
      ["featured", true],
      // * listing follow-up fields — written only by admins / the Admin SDK
      ["approvedTime", Timestamp.fromDate(new Date("2020-01-01"))],
      ["soldTime", Timestamp.fromDate(new Date("2020-01-01"))],
      ["soldVia", "follow-up-email"],
      // * 刊登費 fields — written only by ECPay callbacks / admins
      ["listingFee", { status: "paid", paymentId: "pay1" }],
      ["listingFeeReminder", { sentCount: 0 }],
      // * 熱門加速包 bought with the listing — written only by ECPay callbacks
      ["acceleration", { plan: "hot", source: "bundle", paymentId: "pay1" }],
      // * 跑馬燈 days — written only by admins
      ["marquee", { plan: "urgent", startedAt: Timestamp.now() }],
      // * 「您從哪裡知道 Bezold？」 is answered once, on /sell
      ["acquisitionSource", "google_ads"],
      ["acquisitionSourceOther", "改過的來源"],
    ];
    for (const [field, value] of protectedFields) {
      it(`cannot change ${field}`, async () => {
        await seed(env, storePath, storeDoc());
        const { seller } = actors(env);
        await assertFails(
          updateDoc(doc(seller.firestore(), storePath), {
            [field]: value,
            updateTime: serverTimestamp(),
          }),
        );
      });
    }

    // * a paid or awaiting listing stays editable; the edit never touches the fee
    for (const listingFee of [
      { status: "paid", paymentId: "pay1" },
      { status: "awaiting_payment", paymentId: "pay1" },
    ]) {
      it(`can edit a listing whose fee is ${listingFee.status}`, async () => {
        await seed(
          env,
          storePath,
          storeDoc({ status: "approved", listingFee }),
        );
        const { seller } = actors(env);
        await assertSucceeds(
          updateDoc(doc(seller.firestore(), storePath), {
            ...editFormPayload(),
            status: "pending",
          }),
        );
      });
    }

    it("can edit a listing bought with 熱門加速包", async () => {
      await seed(
        env,
        storePath,
        storeDoc({
          status: "approved",
          listingFee: { status: "paid", paymentId: "pay1", plan: "bundle" },
          acceleration: { plan: "hot", source: "bundle", paymentId: "pay1" },
        }),
      );
      const { seller } = actors(env);
      await assertSucceeds(
        updateDoc(doc(seller.firestore(), storePath), {
          ...editFormPayload(),
          status: "pending",
        }),
      );
    });

    it("cannot clear or downgrade the listing fee", async () => {
      await seed(
        env,
        storePath,
        storeDoc({ listingFee: { status: "awaiting_payment" } }),
      );
      const { seller } = actors(env);
      await assertFails(
        updateDoc(doc(seller.firestore(), storePath), {
          listingFee: { status: "waived" },
          updateTime: serverTimestamp(),
        }),
      );
    });

    it("must stamp updateTime with the server time", async () => {
      await seed(env, storePath, storeDoc({ status: "pending" }));
      const sellerDb = actors(env).seller.firestore();
      await assertFails(
        updateDoc(doc(sellerDb, storePath), { storeName: "沒有更新時間" }),
      );
      await assertFails(
        updateDoc(doc(sellerDb, storePath), {
          storeName: "自己填時間",
          updateTime: Timestamp.fromDate(new Date("2030-01-01")),
        }),
      );
    });
  });

  describe(`${collectionName} update — others`, () => {
    it("another seller cannot edit the store", async () => {
      await seed(env, storePath, storeDoc({ status: "pending" }));
      const { otherSeller } = actors(env);
      await assertFails(
        updateDoc(doc(otherSeller.firestore(), storePath), editFormPayload()),
      );
    });

    it("an anonymous visitor cannot edit the store", async () => {
      await seed(env, storePath, storeDoc({ status: "pending" }));
      const { anonymous } = actors(env);
      await assertFails(
        updateDoc(doc(anonymous.firestore(), storePath), statusChange("sold")),
      );
    });

    // * admin list status buttons, edit page, drafts → any change
    it("an admin can approve, tag and reassign", async () => {
      await seed(env, storePath, storeDoc({ status: "pending" }));
      const { admin } = actors(env);
      await assertSucceeds(
        updateDoc(doc(admin.firestore(), storePath), {
          status: "approved",
          tags: ["RECOMMENDED"],
          user: "bossUserDocId",
          updateTime: serverTimestamp(),
        }),
      );
    });

    // * StoreDetailDrawer 免付款
    it("an admin can waive the listing fee", async () => {
      await seed(env, storePath, storeDoc({ status: "pending" }));
      const { admin } = actors(env);
      await assertSucceeds(
        updateDoc(doc(admin.firestore(), storePath), {
          listingFee: { status: "waived", waivedBy: UID.admin },
          updateTime: serverTimestamp(),
        }),
      );
    });

    // * Store List drawer 跑馬燈 → startMarqueeAsAdmin / stopMarqueeAsAdmin
    it("an admin can switch the 跑馬燈 on and off", async () => {
      await seed(env, storePath, storeDoc({ status: "approved" }));
      const { admin } = actors(env);
      const storeRef = doc(admin.firestore(), storePath);
      await assertSucceeds(
        updateDoc(storeRef, {
          marquee: { plan: "basic", startedAt: serverTimestamp() },
          updateTime: serverTimestamp(),
        }),
      );
      await assertSucceeds(
        updateDoc(storeRef, {
          marquee: deleteField(),
          updateTime: serverTimestamp(),
        }),
      );
    });

    it("an admin can turn any listing into a draft", async () => {
      await seed(env, storePath, storeDoc({ status: "sold" }));
      const { admin } = actors(env);
      await assertSucceeds(
        updateDoc(doc(admin.firestore(), storePath), statusChange("draft")),
      );
    });
  });
}

// * ── Digital assets (/sell 數位資產, /my-listings edit) ──────────────────

// * SellForm's digital submit: DIGITAL_ASSET_EMPTY_LOCATION +
// * digitalAssetWriteFields — no areaPing / monthlyRent / equipment, and no
// * verificationImages until the upload step
const digitalSellFormPayload = (overrides: Record<string, unknown> = {}) => ({
  storeName: "手作飾品蝦皮賣場",
  description: "賣家刊登的數位資產",
  price: 500000,
  priceNegotiable: false,
  city: "",
  district: "",
  location: "",
  category: "",
  listingType: "digital",
  digitalTypes: ["ECOMMERCE", "SOCIAL"],
  assetUrl: "https://shopee.tw/example-shop",
  priceMax: 1000000,
  operatingYears: 3,
  monthlyRevenue: 80000,
  tags: [],
  currency: "TWD",
  user: UID.seller,
  images: [],
  status: "pending",
  acquisitionSource: "ai_tool",
  acquisitionSourceOther: "",
  createTime: serverTimestamp(),
  updateTime: serverTimestamp(),
  ...overrides,
});

// * an existing digital listing, as the admin SDK or SellForm left it
const digitalStoreDoc = (overrides: Record<string, unknown> = {}) =>
  storeDoc({
    city: "",
    district: "",
    location: "",
    category: "",
    areaPing: null,
    monthlyRent: null,
    equipment: null,
    listingType: "digital",
    digitalTypes: ["ECOMMERCE"],
    assetUrl: "https://shopee.tw/example-shop",
    priceMax: 0,
    verificationImages: [],
    ...overrides,
  });

// * EditListingForm's digital submit (before the optional status)
const digitalEditFormPayload = () => ({
  storeName: "改過的賣場名稱",
  description: "賣家更新描述",
  price: 400000,
  priceNegotiable: true,
  digitalTypes: ["SOCIAL"],
  assetUrl: "https://www.facebook.com/groups/example",
  priceMax: 600000,
  operatingYears: 4,
  monthlyRevenue: 90000,
  updateTime: serverTimestamp(),
});

for (const collectionName of STORE_COLLECTIONS) {
  const storePath = `${collectionName}/store1`;
  const screenshotPath = `${collectionName}/store1/verification/rev-a1b2c3.webp`;

  describe(`${collectionName} digital create`, () => {
    it("a seller can submit a digital asset", async () => {
      const { seller } = actors(env);
      await assertSucceeds(
        addDoc(
          collection(seller.firestore(), collectionName),
          digitalSellFormPayload(),
        ),
      );
    });

    // * optional 經營時間 / 平均月營收 left out, no upper bound (priceMax 0)
    it("a seller can submit with only the required digital fields", async () => {
      const {
        operatingYears: _operatingYears,
        monthlyRevenue: _monthlyRevenue,
        ...requiredOnly
      } = digitalSellFormPayload({ priceMax: 0 });
      const { seller } = actors(env);
      await assertSucceeds(
        addDoc(collection(seller.firestore(), collectionName), requiredOnly),
      );
    });

    const deniedPayloads: [string, Record<string, unknown>][] = [
      ["listingType physical", { listingType: "physical" }],
      ["an unknown listingType", { listingType: "franchise" }],
      ["verification screenshots", { verificationImages: [screenshotPath] }],
      ["an empty verificationImages", { verificationImages: [] }],
    ];
    for (const [label, overrides] of deniedPayloads) {
      it(`a seller cannot create with ${label}`, async () => {
        const { seller } = actors(env);
        await assertFails(
          addDoc(
            collection(seller.firestore(), collectionName),
            digitalSellFormPayload(overrides),
          ),
        );
      });
    }
  });

  describe(`${collectionName} digital update — owner`, () => {
    for (const status of ["pending", "approved", "rejected"]) {
      it(`can edit the digital fields on a ${status} listing`, async () => {
        await seed(env, storePath, digitalStoreDoc({ status }));
        const { seller } = actors(env);
        await assertSucceeds(
          updateDoc(doc(seller.firestore(), storePath), {
            ...digitalEditFormPayload(),
            ...(status === "pending" ? {} : { status: "pending" }),
          }),
        );
      });

      // * uploadVerificationImageByFile / deleteVerificationImage
      it(`can add and remove screenshots on a ${status} listing`, async () => {
        await seed(env, storePath, digitalStoreDoc({ status }));
        const sellerDb = actors(env).seller.firestore();
        await assertSucceeds(
          updateDoc(doc(sellerDb, storePath), {
            verificationImages: arrayUnion(screenshotPath),
            updateTime: serverTimestamp(),
          }),
        );
        await assertSucceeds(
          updateDoc(doc(sellerDb, storePath), {
            verificationImages: arrayRemove(screenshotPath),
            updateTime: serverTimestamp(),
          }),
        );
      });
    }

    it("cannot switch a digital listing to physical", async () => {
      await seed(env, storePath, digitalStoreDoc({ status: "pending" }));
      const { seller } = actors(env);
      await assertFails(
        updateDoc(doc(seller.firestore(), storePath), {
          listingType: "physical",
          updateTime: serverTimestamp(),
        }),
      );
    });

    it("cannot switch a physical listing to digital", async () => {
      await seed(env, storePath, storeDoc({ status: "pending" }));
      const { seller } = actors(env);
      await assertFails(
        updateDoc(doc(seller.firestore(), storePath), {
          listingType: "digital",
          updateTime: serverTimestamp(),
        }),
      );
    });

    for (const status of ["draft", "sold"]) {
      it(`cannot add screenshots to a ${status} listing`, async () => {
        await seed(env, storePath, digitalStoreDoc({ status }));
        const { seller } = actors(env);
        await assertFails(
          updateDoc(doc(seller.firestore(), storePath), {
            verificationImages: arrayUnion(screenshotPath),
            updateTime: serverTimestamp(),
          }),
        );
      });
    }
  });

  describe(`${collectionName} digital update — others`, () => {
    it("another seller cannot edit the digital fields", async () => {
      await seed(env, storePath, digitalStoreDoc({ status: "pending" }));
      const { otherSeller } = actors(env);
      await assertFails(
        updateDoc(
          doc(otherSeller.firestore(), storePath),
          digitalEditFormPayload(),
        ),
      );
    });

    it("another seller cannot add screenshots", async () => {
      await seed(env, storePath, digitalStoreDoc({ status: "pending" }));
      const { otherSeller } = actors(env);
      await assertFails(
        updateDoc(doc(otherSeller.firestore(), storePath), {
          verificationImages: arrayUnion(screenshotPath),
          updateTime: serverTimestamp(),
        }),
      );
    });
  });
}
