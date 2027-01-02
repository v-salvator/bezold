// One-off script for the 美業 category: finds stores that look like beauty
// businesses but are filed elsewhere, and moves the ones you confirm.
//
// Run it only AFTER the deploy that adds 美業. Until then the live site does
// not know BEAUTY and leaves moved stores out of the unfiltered /store-list.
//
// Dry run (default — lists likely stores, writes nothing):
//   node --env-file=.env.development scripts/recategorize-beauty.mjs
// Move the stores you checked (mockStore):
//   node --env-file=.env.development scripts/recategorize-beauty.mjs --apply --ids=<id,id>
// Prod (prodStore) needs --prod as well, on purpose:
//   node --env-file=.env scripts/recategorize-beauty.mjs --prod [--apply --ids=<id,id>]
//
// Keywords only suggest: --apply changes nothing but the ids you pass. Each
// move prints the previous category, so keep the output to undo one in admin.

import { cert, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { STORE_CATEGORY } from "../types/StoreCategory.ts";
import { STORE_CATEGORIES } from "../constant/storeType.ts";

const BEAUTY_WORDS =
  /美業|美髮|美甲|美睫|接睫|美容|護膚|做臉|霧眉|紋繡|髮廊|髮型|理髮|剪髮|染燙|沙龍|\b(?:spa|salon|nails?|hair)\b/i;
// * these stay in 其他 — flagged so they are not picked by mistake
const EXCLUDED_WORDS = /寵物|按摩|養生館|刺青/;
const BATCH_SIZE = 400;

const apply = process.argv.includes("--apply");
const prod = process.argv.includes("--prod");
const collectionName = prod ? "prodStore" : "mockStore";
const ids = [
  ...new Set(
    (process.argv.find((argument) => argument.startsWith("--ids=")) ?? "")
      .replace("--ids=", "")
      .split(",")
      .map((id) => id.trim())
      .filter(Boolean),
  ),
];

const credentialFromEnv = () => {
  const env = (name) => process.env[`FIREBASE_SERVER_${name}`];
  if (!env("PROJECT_ID") || !env("PRIVATE_KEY")) {
    console.error("FIREBASE_SERVER_* is not set — pass --env-file.");
    process.exit(1);
  }
  return cert({
    projectId: env("PROJECT_ID"),
    clientEmail: env("CLIENT_EMAIL"),
    privateKey: env("PRIVATE_KEY").replace(/\\n/g, "\n"),
  });
};

const categoryLabel = (key) =>
  STORE_CATEGORIES.find((category) => category.key === key)?.label ??
  (key || "未填");

// * null when the store can be moved, otherwise why not
const skipReason = (doc) => {
  if (!doc.exists) return "not found";
  if (doc.get("listingType") === "digital") return "digital asset";
  if (doc.get("category") === STORE_CATEGORY.BEAUTY) return "already 美業";
  return null;
};

const listCandidates = async (db) => {
  const snapshot = await db
    .collection(collectionName)
    .select("storeName", "description", "category", "status", "listingType")
    .get();
  const candidates = snapshot.docs.flatMap((doc) => {
    if (skipReason(doc)) return [];
    const text = `${doc.get("storeName") ?? ""} ${doc.get("description") ?? ""}`;
    const match = text.match(BEAUTY_WORDS);
    if (!match) return [];
    return {
      id: doc.id,
      status: doc.get("status") ?? "pending",
      category: categoryLabel(doc.get("category")),
      name: doc.get("storeName"),
      matched: match[0],
      check: text.match(EXCLUDED_WORDS)?.[0] ?? "",
    };
  });
  console.log(
    `${collectionName}: ${snapshot.size} listings, ${candidates.length} look like 美業`,
  );
  console.table(candidates);
  console.log("「check」 names a word for a business that stays in 其他.");
  console.log("Dry run — nothing written. Add --apply --ids=<id,id> to move.");
};

const moveStores = async (db) => {
  const collection = db.collection(collectionName);
  const docs = await db.getAll(...ids.map((id) => collection.doc(id)));
  const targets = docs.filter((doc) => {
    const reason = skipReason(doc);
    if (reason) console.log(`skipped ${doc.id}: ${reason}`);
    return !reason;
  });

  for (let start = 0; start < targets.length; start += BATCH_SIZE) {
    const batch = db.batch();
    const chunk = targets.slice(start, start + BATCH_SIZE);
    for (const doc of chunk) {
      // * updateTime is left alone: the seller did not edit the listing
      batch.update(doc.ref, { category: STORE_CATEGORY.BEAUTY });
    }
    await batch.commit();
    for (const doc of chunk) {
      console.log(
        `moved ${doc.id} ${doc.get("storeName")}: ${categoryLabel(doc.get("category"))} (${doc.get("category") || "empty"}) → 美業`,
      );
    }
  }
  console.log(`${collectionName}: moved ${targets.length} of ${ids.length}.`);
};

const main = async () => {
  if (apply && ids.length === 0) {
    console.error("--apply needs --ids=<id,id>: run a dry run first.");
    process.exit(1);
  }
  if (!apply && ids.length > 0) {
    console.log("--ids is ignored without --apply.");
  }
  initializeApp({ credential: credentialFromEnv() });
  const db = getFirestore();
  await (apply ? moveStores(db) : listCandidates(db));
};

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
