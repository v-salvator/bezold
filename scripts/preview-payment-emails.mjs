// Renders the 刊登費 emails (付款成功信, 未付款提醒信) with sample data to
// HTML files for review in a browser. Sends nothing.
//
//   node scripts/preview-payment-emails.mjs [output directory]
//
// The default output directory is the system temp folder.

import { mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import QRCode from "qrcode";
import {
  listingFeePaidEmail,
  listingFeeReminderEmail,
} from "../lib/payment/emailTemplates.ts";
import { LISTING_FEE_PAYMENT_METHODS } from "../constant/payment.ts";

const outputDirectory = process.argv[2] ?? join(tmpdir(), "bezold-emails");
mkdirSync(outputDirectory, { recursive: true });

const appUrl = "https://www.bezold.com.tw";
const stats = { physicalListings: 152, digitalAssets: 3, cities: 14, sold: 17 };
const sample = { appUrl, storeName: "範例咖啡廳", sellerName: "Katri Huang" };

const emails = {
  "listing-fee-paid": listingFeePaidEmail({
    ...sample,
    amountLabel: "NT$500",
    paidDateLabel: "2026/12/02",
    paymentMethodLabel: "綠界 ATM",
    stats,
  }),
  "listing-fee-paid-bundle": listingFeePaidEmail({
    ...sample,
    amountLabel: "NT$3,500",
    paidDateLabel: "2026/12/02",
    paymentMethodLabel: "信用卡",
    stats,
    bundle: true,
  }),
  "listing-fee-reminder": listingFeeReminderEmail({
    ...sample,
    amountLabel: "NT$500",
    listedDateLabel: "2026/12/02",
    payUrl: `${appUrl}/pay/samplePaymentId0001`,
    // * preview only: a data: URL (real emails link the PNG route, since
    // * Gmail hides data: images)
    qrImageUrl: await QRCode.toDataURL(`${appUrl}/pay/samplePaymentId0001`, {
      width: 360,
      margin: 2,
    }),
    paymentMethods: LISTING_FEE_PAYMENT_METHODS,
    stats,
  }),
};

for (const [name, email] of Object.entries(emails)) {
  writeFileSync(join(outputDirectory, `${name}.html`), email.html);
  writeFileSync(
    join(outputDirectory, `${name}.txt`),
    `Subject: ${email.subject}\n\n${email.text}`,
  );
  console.log(`${name}: ${join(outputDirectory, `${name}.html`)}`);
}
