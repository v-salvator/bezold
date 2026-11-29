import { NextRequest, NextResponse } from "next/server";
import { findStoresCreatedSince } from "@/firebase/serverUtils/payment";
import { getSiteStats } from "@/firebase/serverUtils/store";
import { resolveSellerRecipients } from "@/firebase/serverUtils/followUp";
import { isDevEnvironment, testRecipient } from "@/lib/followUp/delivery";
import { sendListingFeeReminder } from "@/lib/payment/reminder";
import { LISTING_FEE_START } from "@/constant/payment";
import { parseMaxPerRun } from "@/utils/followUp";
import { isDueForAutoReminder } from "@/utils/payment";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// * a few at a time — gentle on Brevo
const SEND_CONCURRENCY = 5;

// * Vercel Cron sends `Authorization: Bearer $CRON_SECRET`. No secret
// * configured = nobody gets in.
const isAuthorized = (request: NextRequest) => {
  const secret = process.env.CRON_SECRET;
  return (
    Boolean(secret) &&
    request.headers.get("authorization") === `Bearer ${secret}`
  );
};

const emailDomain = (email: string | null) => email?.split("@")[1] ?? null;

// * daily (vercel.json): the one automatic 未付款提醒信, 3 days after a
// * listing was created, for listings that still owe the fee and were never
// * reminded. ?dryRun=1 lists who would get one and writes nothing — it works
// * even while FEE_REMINDER_ENABLED is off.
export async function GET(request: NextRequest) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const dryRun = request.nextUrl.searchParams.get("dryRun") === "1";

  if (!dryRun && process.env.FEE_REMINDER_ENABLED !== "true") {
    return NextResponse.json({ disabled: true });
  }
  if (!dryRun && isDevEnvironment() && !testRecipient()) {
    return NextResponse.json(
      { error: "missing_test_recipient" },
      { status: 500 },
    );
  }

  const now = new Date();
  const due = (await findStoresCreatedSince(LISTING_FEE_START)).filter(
    (store) => isDueForAutoReminder(store, now),
  );
  const maxPerRun = parseMaxPerRun(process.env.FEE_REMINDER_MAX_PER_RUN);
  // * oldest first, so a capped run never starves the longest-waiting
  const toSend = [...due]
    .sort(
      (left, right) => left.createTime.getTime() - right.createTime.getTime(),
    )
    .slice(0, maxPerRun);

  if (dryRun) {
    const recipients = await resolveSellerRecipients(toSend);
    return NextResponse.json({
      dryRun: true,
      due: due.length,
      toSend: toSend.map((store) => ({
        storeId: store.id,
        storeName: store.storeName,
        createTime: store.createTime.toISOString(),
        // * domain only — enough to spot test accounts, no addresses in logs
        recipientDomain: emailDomain(recipients.get(store.id)?.email ?? null),
      })),
      deferred: due.length - toSend.length,
    });
  }

  const stats = await getSiteStats();
  const counts = { sent: 0, no_email: 0, send_failed: 0 };
  for (let index = 0; index < toSend.length; index += SEND_CONCURRENCY) {
    const results = await Promise.all(
      toSend
        .slice(index, index + SEND_CONCURRENCY)
        .map((store) =>
          sendListingFeeReminder(store, { automatic: true, stats }),
        ),
    );
    for (const result of results) counts[result] += 1;
  }

  const summary = {
    due: due.length,
    ...counts,
    deferred: due.length - toSend.length,
  };
  console.log("[listing-fee-reminder]", JSON.stringify(summary));
  return NextResponse.json(summary);
}
