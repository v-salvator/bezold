// * no `@/` imports — tests/unit runs this file with plain `node --test`. The
// * caller formats prices and labels with the site's helpers and passes plain
// * strings in. Shared pieces live in lib/email/layout.ts.
import {
  COLOR,
  escapeHtml,
  greeting,
  heading,
  infoCard,
  paragraph,
  primaryButton,
  secondaryButton,
  shell,
  signOff,
  trimSlash,
  type EmailContent,
} from "../email/layout.ts";

export type { EmailContent };

export interface FollowUpEmailInput {
  appUrl: string; // * links point here (localhost in dev)
  storeId: string;
  storeName: string;
  sellerName: string; // * "" → plain 您好
  rows: [label: string, value: string][]; // * already formatted, empty ones left out
  token: string;
}

export interface SoldConfirmationInput {
  appUrl: string;
  storeId: string;
  storeName: string;
  sellerName: string;
  soldAtLabel: string; // * e.g. 2026/11/08 14:32 (Asia/Taipei)
}

export const followUpEmail = (input: FollowUpEmailInput): EmailContent => {
  const appUrl = trimSlash(input.appUrl);
  const storeUrl = `${appUrl}/store/${input.storeId}`;
  // * raw URL for the text part; the HTML href needs & escaped
  const checkUrl = (answer: "still_selling" | "sold") =>
    `${appUrl}/listing-check?t=${input.token}&answer=${answer}`;
  const hello = greeting(input.sellerName);

  const html = shell({
    preheader: "點一下告訴我們，不用登入。",
    body: `
  ${heading(input.storeName, "還在頂讓嗎？", "刊登狀態確認")}
  <tr><td style="padding:24px 28px 8px;">
    ${paragraph(escapeHtml(hello))}
    ${paragraph("為了讓買家看到的資訊都是正確的，我們每 30 天會跟您確認一次刊登狀態。點下面其中一個按鈕就好，不用登入。")}
  </td></tr>
  ${infoCard({
    label: "您的刊登",
    title: input.storeName,
    rows: input.rows,
    link: { href: storeUrl, label: "查看刊登頁 →" },
  })}
  <tr><td style="padding:24px 28px 0;">
    ${primaryButton(escapeHtml(checkUrl("still_selling")), "還在頂讓 →")}
    ${secondaryButton(escapeHtml(checkUrl("sold")), "已經頂讓了")}
    <div style="margin-top:18px;font-size:13px;line-height:1.9;color:${COLOR.muted};">
      ※ 選「已經頂讓了」，刊登會立即改成「已頂讓」，之後不再寄確認信。<br>
      ※ 沒有回覆的話，刊登會照常顯示。<br>
      ※ 連結 30 天內有效，只能使用一次。
    </div>
  </td></tr>
  ${signOff("資料有變動（租金、頂讓金、照片），也可以直接回信告訴我們。")}`,
  });

  const text = [
    hello,
    "",
    `您在 Bezold 刊登的「${input.storeName}」還在頂讓嗎？為了讓買家看到的資訊都是正確的，我們每 30 天會跟您確認一次。點下面其中一個連結就好，不用登入。`,
    "",
    ...input.rows.map(([label, value]) => `${label}：${value}`),
    `刊登頁：${storeUrl}`,
    "",
    `還在頂讓：${checkUrl("still_selling")}`,
    `已經頂讓了：${checkUrl("sold")}`,
    "",
    "選「已經頂讓了」，刊登會立即改成「已頂讓」，之後不再寄確認信。沒有回覆的話，刊登會照常顯示。連結 30 天內有效，只能使用一次。",
    "",
    "資料有變動（租金、頂讓金、照片），也可以直接回信告訴我們。",
    "Bezold 團隊",
    "",
    "不想再收到 Bezold 的通知，回覆「取消」即可。",
  ].join("\n");

  return {
    subject: `「${input.storeName}」還在頂讓嗎？`,
    html,
    text,
  };
};

export const soldConfirmationEmail = (
  input: SoldConfirmationInput,
): EmailContent => {
  const storeUrl = `${trimSlash(input.appUrl)}/store/${input.storeId}`;
  const hello = greeting(input.sellerName);

  const html = shell({
    preheader: "您的刊登已改成已頂讓。如非本人操作，請直接回覆此信。",
    body: `
  ${heading(input.storeName, "恭喜成交！", "刊登狀態更新")}
  <tr><td style="padding:24px 28px 8px;">
    ${paragraph(escapeHtml(hello))}
    ${paragraph("我們已依照您的回覆，把刊登改成「已頂讓」。刊登頁會標示已頂讓，也不會再顯示您的聯絡方式，之後不會再寄確認信給您。")}
  </td></tr>
  ${infoCard({
    label: "刊登狀態",
    title: input.storeName,
    rows: [
      ["狀態", "已頂讓"],
      ["更新時間", input.soldAtLabel],
      ["更新方式", "回覆追蹤信"],
    ],
    link: { href: storeUrl, label: "查看刊登頁 →" },
  })}
  <tr><td style="padding:20px 28px 0;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#ffffff" style="border-left:4px solid ${COLOR.accent};background:#ffffff;">
      <tr><td style="padding:14px 16px;font-size:15px;line-height:1.8;">
        <b>不是您本人操作的？</b><br>請直接回覆這封信，我們會幫您恢復刊登。
      </td></tr>
    </table>
  </td></tr>
  ${signOff("謝謝您使用 Bezold，祝新的開始一切順利！")}`,
  });

  const text = [
    hello,
    "",
    `我們已依照您的回覆，把「${input.storeName}」改成「已頂讓」（${input.soldAtLabel}）。刊登頁會標示已頂讓，也不會再顯示您的聯絡方式。`,
    `刊登頁：${storeUrl}`,
    "",
    "不是您本人操作的？請直接回覆這封信，我們會幫您恢復刊登。",
    "",
    "Bezold 團隊",
  ].join("\n");

  return {
    subject: `「${input.storeName}」已改成已頂讓`,
    html,
    text,
  };
};
