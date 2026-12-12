// Renders the verify-email and reset-password emails with sample data to HTML
// files for review in a browser. Sends nothing.
//
//   node scripts/preview-auth-emails.mjs [output directory]
//
// The default output directory is the system temp folder.

import { mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  resetPasswordContent,
  verifyEmailContent,
} from "../lib/auth/emailTemplates.ts";

const outputDirectory = process.argv[2] ?? join(tmpdir(), "bezold-emails");
mkdirSync(outputDirectory, { recursive: true });

const email = "seller@example.com";
const link = (mode) =>
  `https://www.bezold.com.tw/auth/action?mode=${mode}&oobCode=SAMPLE_CODE&lang=zh-TW`;

const emails = {
  "auth-verify-email": verifyEmailContent({ email, link: link("verifyEmail") }),
  "auth-reset-password": resetPasswordContent({
    email,
    link: link("resetPassword"),
  }),
};

for (const [name, content] of Object.entries(emails)) {
  const path = join(outputDirectory, `${name}.html`);
  writeFileSync(path, content.html);
  console.log(`${content.subject}\n  ${path}`);
}
