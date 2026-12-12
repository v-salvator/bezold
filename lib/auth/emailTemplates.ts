// * Verify-email and reset-password emails, sent through Brevo instead of
// * Firebase (see ./actionLink.ts). No `@/` imports — tests/unit and
// * scripts/preview-auth-emails.mjs run this file with plain `node`.
import {
  COLOR,
  escapeHtml,
  paragraph,
  primaryButton,
  shell,
  signOff,
  type EmailContent,
} from "../email/layout.ts";

interface AuthEmailInput {
  email: string; // * the account's address, shown so people know which one
  link: string; // * {APP_URL}/auth/action?mode=…&oobCode=…
}

const intro = (eyebrow: string, title: string) => `
  <tr><td style="padding:32px 28px 0;">
    <div style="font-size:12px;letter-spacing:2px;color:${COLOR.accent};">BEZOLD&nbsp; ${eyebrow}</div>
    <div style="margin-top:12px;font-size:28px;line-height:1.35;font-weight:800;">${title}</div>
  </td></tr>`;

// * the raw link under the button, for clients that block buttons
const fallbackLink = (link: string) =>
  paragraph(
    `<span style="font-size:13px;color:${COLOR.muted};">按鈕沒反應的話，請複製這個網址到瀏覽器開啟：<br><a href="${escapeHtml(link)}" style="color:${COLOR.ink};word-break:break-all;">${escapeHtml(link)}</a></span>`,
  );

export function verifyEmailContent({
  email,
  link,
}: AuthEmailInput): EmailContent {
  const body = `
  ${intro("信箱驗證", "請驗證您的電子信箱")}
  <tr><td style="padding:20px 28px 0;">
    ${paragraph(`您好，請點下方按鈕驗證 <b>${escapeHtml(email)}</b>，完成後就能刊登店面、查看賣家聯絡方式。`)}
    ${primaryButton(escapeHtml(link), "驗證我的信箱 →")}
    ${fallbackLink(link)}
    ${paragraph(`<span style="font-size:14px;color:${COLOR.muted};">如果您沒有註冊 Bezold，請忽略這封信。</span>`)}
  </td></tr>
  ${signOff("謝謝您，")}`;

  return {
    subject: "請驗證您的 Bezold 電子信箱",
    html: shell({ preheader: "點一下按鈕就完成驗證", body }),
    text: [
      "您好，",
      "",
      `請開啟下面的連結驗證 ${email}，完成後就能刊登店面、查看賣家聯絡方式。`,
      "",
      link,
      "",
      "如果您沒有註冊 Bezold，請忽略這封信。",
      "",
      "Bezold 團隊",
    ].join("\n"),
  };
}

export function resetPasswordContent({
  email,
  link,
}: AuthEmailInput): EmailContent {
  const body = `
  ${intro("重設密碼", "重設您的 Bezold 密碼")}
  <tr><td style="padding:20px 28px 0;">
    ${paragraph(`您好，我們收到 <b>${escapeHtml(email)}</b> 重設密碼的要求。請點下方按鈕設定新密碼。`)}
    ${primaryButton(escapeHtml(link), "設定新密碼 →")}
    ${fallbackLink(link)}
    ${paragraph(`<span style="font-size:14px;color:${COLOR.muted};">如果不是您本人申請，請忽略這封信，您的密碼不會改變。</span>`)}
  </td></tr>
  ${signOff("謝謝您，")}`;

  return {
    subject: "重設您的 Bezold 密碼",
    html: shell({ preheader: "點一下按鈕設定新密碼", body }),
    text: [
      "您好，",
      "",
      `我們收到 ${email} 重設密碼的要求。請開啟下面的連結設定新密碼：`,
      "",
      link,
      "",
      "如果不是您本人申請，請忽略這封信，您的密碼不會改變。",
      "",
      "Bezold 團隊",
    ].join("\n"),
  };
}
