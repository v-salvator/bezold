// * shared email building blocks for every Bezold email (listing follow-up,
// * sold confirmation, 刊登費). No `@/` imports — tests/unit and plain `node`
// * scripts run these files directly.
//
// * Mail clients drop <style>, flexbox and web fonts, so everything is tables
// * and inline styles. Design reference: docs/listing-follow-up-prototype.html

export interface EmailContent {
  subject: string;
  html: string;
  text: string;
}

// * images always come from production — mail clients can't load localhost
export const ASSET_ORIGIN = "https://www.bezold.com.tw";
export const HEADER_IMAGE = `${ASSET_ORIGIN}/email/bezold-email-header.png`;
export const LINE_URL = "https://line.me/ti/p/~bezoldtw";

export const COLOR = {
  ink: "#1c1a17",
  paper: "#f6f2e9",
  paper2: "#ece5d3",
  accent: "#b33a1d",
  muted: "#736b61",
  footerText: "#d8d0c0",
  footerDim: "#9c9384",
};

export const FONT =
  "-apple-system,BlinkMacSystemFont,'PingFang TC','Noto Sans TC','Microsoft JhengHei',sans-serif";

const ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

export const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (character) => ESCAPES[character]);

export const trimSlash = (url: string) => url.replace(/\/$/, "");

export const greeting = (sellerName: string) =>
  sellerName.trim() ? `${sellerName.trim()} 您好，` : "您好，";

export const shell = ({
  preheader,
  body,
}: {
  preheader: string;
  body: string;
}) => `<!doctype html>
<html lang="zh-Hant"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light">
</head>
<body style="margin:0;padding:0;background:${COLOR.paper2};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${COLOR.paper2}" style="background:${COLOR.paper2};">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${COLOR.paper}" style="max-width:600px;background:${COLOR.paper};border:1px solid ${COLOR.ink};border-radius:6px;font-family:${FONT};color:${COLOR.ink};">
  <tr><td align="center" bgcolor="${COLOR.ink}" style="background:${COLOR.ink};padding:28px 24px;border-radius:5px 5px 0 0;">
    <img src="${HEADER_IMAGE}" width="360" alt="Bezold 必售！頂讓創業平台" style="display:block;width:360px;max-width:100%;height:auto;border:0;color:${COLOR.paper};font-size:20px;font-weight:700;">
  </td></tr>
  ${body}
  <tr><td align="center" bgcolor="${COLOR.ink}" style="background:${COLOR.ink};padding:28px 24px;font-size:13px;line-height:1.9;color:${COLOR.footerText};border-radius:0 0 5px 5px;">
    Bezold 必售！｜台灣店面頂讓媒合平台<br>真實刊登 · 買賣直接聯絡
    <div style="margin:14px 0;">
      <a href="${ASSET_ORIGIN}/store-guide" style="color:${COLOR.paper};text-decoration:underline;">頂讓指南</a>
      <span style="color:#5c564d;">&nbsp;·&nbsp;</span>
      <a href="${LINE_URL}" style="color:${COLOR.paper};text-decoration:underline;">LINE 客服：bezoldtw</a>
    </div>
    <span style="font-size:12px;color:${COLOR.footerDim};">不想再收到 Bezold 的通知，回覆「取消」即可</span>
  </td></tr>
</table>
</td></tr></table>
</body></html>`;

export const heading = (
  storeName: string,
  accentLine: string,
  eyebrow: string,
) => `
  <tr><td style="padding:32px 28px 0;">
    <div style="font-size:12px;letter-spacing:2px;color:${COLOR.accent};">BEZOLD&nbsp; ${eyebrow}</div>
    <div style="margin-top:12px;font-size:28px;line-height:1.35;font-weight:800;">「${escapeHtml(storeName)}」</div>
    <div style="font-size:28px;line-height:1.35;font-weight:800;color:${COLOR.accent};">${accentLine}</div>
  </td></tr>`;

export const paragraph = (html: string) =>
  `<p style="margin:0 0 14px;font-size:16px;line-height:1.8;">${html}</p>`;

export const infoCard = ({
  label,
  title,
  rows,
  link,
}: {
  label: string;
  title: string;
  rows: [string, string][];
  link: { href: string; label: string };
}) => `
  <tr><td style="padding:8px 28px 0;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${COLOR.paper2}" style="background:${COLOR.paper2};border:1px dashed ${COLOR.ink};border-radius:4px;">
      <tr><td style="padding:20px 22px;">
        <div style="font-size:12px;letter-spacing:2px;color:${COLOR.accent};">${label}</div>
        <div style="margin:10px 0 12px;font-size:19px;font-weight:600;">${escapeHtml(title)}</div>
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="font-size:15px;line-height:1.6;">
          ${rows
            .map(
              ([rowLabel, rowValue]) =>
                `<tr><td style="padding:4px 18px 4px 0;color:${COLOR.muted};white-space:nowrap;vertical-align:top;">${escapeHtml(rowLabel)}</td><td style="padding:4px 0;font-weight:700;">${escapeHtml(rowValue)}</td></tr>`,
            )
            .join("")}
        </table>
        <div style="margin-top:14px;"><a href="${link.href}" style="color:${COLOR.ink};font-weight:700;font-size:15px;text-decoration:underline;">${link.label}</a></div>
      </td></tr>
    </table>
  </td></tr>`;

// * "bulletproof" buttons: the link fills a table cell, so Outlook still
// * renders a clickable block
export const primaryButton = (href: string, label: string) => `
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 12px;"><tr>
  <td bgcolor="${COLOR.accent}" style="background:${COLOR.accent};border:2px solid ${COLOR.ink};border-radius:4px;box-shadow:4px 4px 0 ${COLOR.ink};">
    <a href="${href}" style="display:inline-block;padding:13px 30px;font-size:17px;font-weight:800;color:#ffffff;text-decoration:none;font-family:${FONT};">${label}</a>
  </td></tr></table>`;

export const secondaryButton = (href: string, label: string) => `
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 4px;"><tr>
  <td bgcolor="#ffffff" style="background:#ffffff;border:1.5px solid ${COLOR.ink};border-radius:4px;">
    <a href="${href}" style="display:inline-block;padding:12px 26px;font-size:16px;font-weight:700;color:${COLOR.ink};text-decoration:none;font-family:${FONT};">${label}</a>
  </td></tr></table>`;

export const signOff = (html: string) => `
  <tr><td style="padding:24px 28px 32px;">
    <div style="border-top:2px solid ${COLOR.ink};padding-top:22px;font-size:16px;line-height:1.8;">${html}<br><b>Bezold 團隊</b></div>
  </td></tr>`;
