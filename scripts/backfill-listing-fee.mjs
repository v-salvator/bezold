// One-off rollout script for the 刊登費: every listing created before
// 2026-12-01 00:00 Taiwan time is exempt, so mark it 免付款
// (listingFee = { status: "waived" }) so admins see it as settled. Listings
// that already have a listingFee are skipped, so it is safe to re-run.
//
// Dry run (default — counts by status, writes nothing):
//   node --env-file=.env.development scripts/backfill-listing-fee.mjs
// Apply to the dev collection (mockStore):
//   node --env-file=.env.development scripts/backfill-listing-fee.mjs --apply
// Prod (prodStore) needs --prod as well, on purpose:
//   node --env-file=.env scripts/backfill-listing-fee.mjs --prod [--apply]
//
// Reads the same FIREBASE_SERVER_* variables as firebase/configs.ts. Run it
// after the deploy, so no listing created before the cutoff is missed.

import { cert, initializeApp } from "firebase-admin/app";
import { getFirestore, Timestamp } from "firebase-admin/firestore";

// * keep in sync with LISTING_FEE_START in constant/payment.ts
const LISTING_FEE_START = new Date("2026-12-01T00:00:00+08:00");
const BATCH_SIZE = 400;

const apply = process.argv.includes("--apply");
const prod = process.argv.includes("--prod");
const collectionName = prod ? "prodStore" : "mockStore";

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

const main = async () => {
  initializeApp({ credential: credentialFromEnv() });
  const db = getFirestore();

  const snapshot = await db
    .collection(collectionName)
    .where("createTime", "<", Timestamp.fromDate(LISTING_FEE_START))
    .get();
  const targets = snapshot.docs.filter((doc) => !doc.get("listingFee"));

  const countByStatus = targets.reduce((counts, doc) => {
    const status = doc.get("status") ?? "pending";
    counts[status] = (counts[status] ?? 0) + 1;
    return counts;
  }, {});
  console.log(
    `${collectionName}: ${snapshot.size} listings created before ${LISTING_FEE_START.toISOString()}, ` +
      `${targets.length} without listingFee`,
  );
  console.table(countByStatus);

  if (!apply) {
    console.log("Dry run — nothing written. Add --apply to write.");
    return;
  }

  for (let start = 0; start < targets.length; start += BATCH_SIZE) {
    const batch = db.batch();
    for (const doc of targets.slice(start, start + BATCH_SIZE)) {
      // * updateTime is left alone: this is bookkeeping, not a listing edit
      batch.update(doc.ref, { listingFee: { status: "waived" } });
    }
    await batch.commit();
  }
  console.log(`Marked ${targets.length} listings 免付款.`);
};

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
