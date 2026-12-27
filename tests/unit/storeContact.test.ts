import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { memberContact, omitSellerContact } from "../../utils/storeContact.ts";
import { LISTING_TYPE } from "../../types/DigitalAsset.ts";
import { STORE_STATUS } from "../../types/StoreStatus.ts";

const userInfo = {
  userName: "王小明",
  phone: "0912-345-678",
  lineId: "seller_line",
  threadsId: "seller_threads",
  email: "seller@example.com",
};
const contact = {
  phone: "0912-345-678",
  lineId: "seller_line",
  threadsId: "seller_threads",
  email: "seller@example.com",
};
const withheld = {
  phone: "",
  lineId: "",
  threadsId: "",
  email: "",
  assetUrl: "",
};
const digital = {
  listingType: LISTING_TYPE.DIGITAL,
  status: STORE_STATUS.APPROVED,
  userInfo,
  assetUrl: "https://shopee.tw/example-shop",
};

describe("memberContact — digital assets", () => {
  it("gives contact details and the asset link once approved", () => {
    assert.deepEqual(memberContact(digital), {
      ...contact,
      assetUrl: "https://shopee.tw/example-shop",
    });
  });

  for (const status of [
    STORE_STATUS.PENDING,
    STORE_STATUS.REJECTED,
    STORE_STATUS.SOLD,
    STORE_STATUS.DRAFT,
    undefined,
  ]) {
    it(`gives nothing when the status is ${status ?? "missing"}`, () => {
      assert.deepEqual(memberContact({ ...digital, status }), withheld);
    });
  }

  it("never includes the screenshots, photos or the seller's name", () => {
    const store = {
      ...digital,
      images: ["prodStore/1/1.png"],
      verificationImages: ["prodStore/1/verification/1.png"],
    };
    assert.deepEqual(Object.keys(memberContact(store)).sort(), [
      "assetUrl",
      "email",
      "lineId",
      "phone",
      "threadsId",
    ]);
  });

  it("drops an asset link that is not http(s)", () => {
    for (const assetUrl of [
      "javascript:alert(1)",
      "data:text/html,hi",
      "shopee.tw/example-shop",
      "",
      undefined,
    ]) {
      assert.equal(memberContact({ ...digital, assetUrl }).assetUrl, "");
    }
  });

  it("trims the asset link", () => {
    assert.equal(
      memberContact({ ...digital, assetUrl: " HTTP://example.com/a " })
        .assetUrl,
      "HTTP://example.com/a",
    );
  });
});

describe("memberContact — physical stores", () => {
  for (const status of [
    STORE_STATUS.APPROVED,
    STORE_STATUS.PENDING,
    STORE_STATUS.REJECTED,
    undefined,
  ]) {
    it(`gives contact details when the status is ${status ?? "missing"}`, () => {
      assert.deepEqual(memberContact({ status, userInfo }), {
        ...contact,
        assetUrl: "",
      });
    });
  }

  for (const status of [STORE_STATUS.SOLD, STORE_STATUS.DRAFT]) {
    it(`gives nothing when ${status}`, () => {
      assert.deepEqual(memberContact({ status, userInfo }), withheld);
    });
  }

  it("answers with blanks when the seller left no details", () => {
    assert.deepEqual(
      memberContact({ status: STORE_STATUS.APPROVED }),
      withheld,
    );
  });
});

describe("omitSellerContact", () => {
  const time = new Date("2026-12-27T00:00:00Z");
  const publicFields = {
    id: "s1",
    storeName: "巷弄老宅咖啡廳",
    location: "",
    description: "",
    price: 1680000,
    currency: "TWD",
    createTime: time,
    updateTime: time,
    status: STORE_STATUS.APPROVED,
  };

  it("drops every admin-only and payment record", () => {
    const publicStore = omitSellerContact({
      ...publicFields,
      images: ["mockStore/s1/1.png"],
      listingFee: { status: "paid", paymentId: "p1" },
      listingFeeReminder: { sentCount: 1 },
      acceleration: {
        plan: "hot",
        source: "bundle",
        paymentId: "p1",
        paidAt: time,
      },
      marquee: { plan: "basic", startedAt: time },
      acquisitionSource: "friend",
      acquisitionSourceOther: "",
    });
    assert.deepEqual(publicStore, {
      ...publicFields,
      images: ["mockStore/s1/1.png"],
    });
  });

  it("blanks a physical seller's contact but keeps the name", () => {
    const publicStore = omitSellerContact({
      ...publicFields,
      images: [],
      userInfo: userInfo as never,
    });
    assert.deepEqual(publicStore.userInfo, {
      userName: "王小明",
      phone: "",
      lineId: "",
      threadsId: "",
      email: "",
    });
  });

  it("keeps a digital listing anonymous and blanks its private links", () => {
    const publicStore = omitSellerContact({
      ...publicFields,
      listingType: LISTING_TYPE.DIGITAL,
      images: ["mockStore/s1/1.png"],
      userInfo: userInfo as never,
      assetUrl: "https://shopee.tw/example-shop",
      verificationImages: ["mockStore/s1/proof.png"],
    });
    assert.deepEqual(publicStore, {
      ...publicFields,
      listingType: LISTING_TYPE.DIGITAL,
      images: [],
      assetUrl: "",
      verificationImages: [],
    });
  });
});
