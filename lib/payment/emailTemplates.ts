// * 刊登費 emails: 付款成功信 and 未付款提醒信. No `@/` imports — tests/unit
// * and scripts/preview-payment-emails.mjs run this file with plain `node`.
// * The caller formats every label and passes plain strings in.
import {
  ASSET_ORIGIN,
  COLOR,
  FONT,
  LINE_URL,
  escapeHtml,
  greeting,
  paragraph,
  primaryButton,
  shell,
  trimSlash,
  type EmailContent,
} from "../email/layout.ts";

export interface EmailStats {
  physicalListings: number;
  digitalAssets: number;
  cities: number;
  sold: number;
}

export interface ListingFeePaidInput {
  appUrl: string;
  storeName: string;
  sellerName: string; // * "" → plain 您好
  amountLabel: string; // * NT$500
  paidDateLabel: string; // * 2026/12/02
  paymentMethodLabel: string; // * 信用卡, 綠界 ATM, …
  stats: EmailStats | null; // * null → no 關於 Bezold card
  bundle?: boolean; // * 刊登＋熱門加速包: no upsell, says when the 30 days start
}

export interface ListingFeeReminderInput {
  appUrl: string;
  storeName: string;
  sellerName: string;
  amountLabel: string;
  listedDateLabel: string; // * when the listing was created
  payUrl: string; // * {APP_URL}/pay/{paymentId}
  qrImageUrl: string; // * {APP_URL}/api/payments/{paymentId}/qr.png
  paymentMethods: string[];
  stats: EmailStats | null;
}

const SIGNER = "Katrina";
const GREEN = "#2f6b4f";

// * a white card with a hard ink shadow, like the site's cards
const card = (inner: string, padding = "18px 20px") => `
  <tr><td style="padding:16px 28px 0;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#ffffff" style="background:#ffffff;border:1.5px solid ${COLOR.ink};border-radius:6px;box-shadow:4px 4px 0 ${COLOR.ink};">
      <tr><td style="padding:${padding};">${inner}</td></tr>
    </table>
  </td></tr>`;

const sectionTitle = (title: string) => `
  <tr><td align="center" style="padding:26px 28px 0;font-size:20px;font-weight:800;">${escapeHtml(title)}</td></tr>`;

// * label above value, one block per row — what the mockups show
const detailCard = (rows: [label: string, value: string][]) =>
  card(
    rows
      .map(
        ([label, value], index) => `
      <div style="padding:10px 0;${index > 0 ? `border-top:1px solid ${COLOR.paper2};` : ""}">
        <div style="font-size:12px;letter-spacing:1px;color:${COLOR.accent};">${escapeHtml(label)}</div>
        <div style="margin-top:4px;font-size:16px;font-weight:700;">${escapeHtml(value)}</div>
      </div>`,
      )
      .join(""),
    "8px 20px",
  );

const signature = (appUrl: string) => `
  <tr><td style="padding:24px 28px 0;font-size:15px;line-height:1.8;">
    祝 順利成交！<br><br>
    ${SIGNER}<br>
    <b>BEZOLD 必售！頂讓創業平台</b><br>
    官方網站 <a href="${appUrl}/" style="color:${COLOR.accent};">${escapeHtml(appUrl.replace(/^https?:\/\//, ""))}</a><br>
    LINE 客服：<a href="${LINE_URL}" style="color:${COLOR.accent};">bezoldtw</a>
  </td></tr>`;

const chip = (label: string) =>
  `<td style="padding:0 4px;"><div style="border:1.5px solid ${COLOR.ink};border-radius:999px;padding:6px 12px;font-size:13px;font-weight:700;white-space:nowrap;">${label}</div></td>`;

const aboutCard = (stats: EmailStats | null) => {
  const numbers = stats
    ? `
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:14px 0 4px;text-align:center;">
        <tr>${[
          [stats.physicalListings, "店面刊登"],
          [stats.digitalAssets, "數位資產"],
          [stats.cities, "覆蓋縣市"],
          [stats.sold, "已頂讓"],
        ]
          .map(
            ([value, label]) =>
              `<td width="25%" style="padding:4px 0;"><div style="font-size:24px;font-weight:800;">${value}</div><div style="font-size:12px;color:${COLOR.muted};">${label}</div></td>`,
          )
          .join("")}</tr>
      </table>`
    : "";
  return card(`
      <div style="font-size:12px;letter-spacing:2px;color:${COLOR.accent};">關於 Bezold</div>
      <div style="margin-top:10px;font-size:15px;line-height:1.8;">Bezold 是「必售！頂讓創業平台」，也是全台店面頂讓網。賣家刊登想頂出的店面，或電商、社群、網站等數位資產；買家找到合適的案件後，直接聯絡賣家。</div>
      <div style="margin-top:8px;font-size:15px;line-height:1.8;">我們只負責讓買賣雙方遇見彼此，不當仲介、不介入談判，成交也不抽成。</div>
      ${numbers}
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:12px auto 6px;"><tr>${chip("真實店家")}${chip("沒有中間人")}${chip("成交不抽成")}</tr></table>
      <div style="margin-top:10px;"><a href="${ASSET_ORIGIN}/about" style="color:${COLOR.accent};font-weight:700;font-size:14px;text-decoration:none;">了解更多 →</a></div>`);
};

const statsText = (stats: EmailStats | null) =>
  stats
    ? `店面刊登 ${stats.physicalListings} · 數位資產 ${stats.digitalAssets} · 覆蓋縣市 ${stats.cities} · 已頂讓 ${stats.sold}`
    : "";

export const listingFeePaidEmail = (
  input: ListingFeePaidInput,
): EmailContent => {
  const appUrl = trimSlash(input.appUrl);
  const hello = greeting(input.sellerName);
  const accelerationUrl = `${appUrl}/acceleration`;
  const itemLabel = input.bundle ? "頂讓刊登＋熱門加速包" : "頂讓刊登";
  const feeLabel = input.bundle ? "刊登費＋熱門加速包" : "刊登費";
  const accelerationNote =
    "熱門加速包的 30 天從刊登上架那天開始算，上架後我們就會開始投放廣告、置頂您的刊登，並讓它出現在網站的跑馬燈。";

  const html = shell({
    preheader: `已收到「${input.storeName}」的${feeLabel} ${input.amountLabel}，謝謝您。`,
    body: `
  <tr><td align="center" style="padding:30px 28px 0;">
    <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
      <td style="width:40px;height:40px;background:${GREEN};border:1.5px solid ${COLOR.ink};border-radius:8px;color:#ffffff;font-size:22px;font-weight:800;text-align:center;line-height:40px;">✓</td>
      <td style="padding-left:14px;font-size:20px;font-weight:800;">付款成功 ${escapeHtml(input.amountLabel)}</td>
    </tr></table>
  </td></tr>
  <tr><td style="padding:24px 28px 0;">
    ${paragraph(escapeHtml(hello))}
    ${paragraph(`我是 Bezold 的 ${SIGNER}。我們已經收到您為「${escapeHtml(input.storeName)}」頂讓刊登所支付的款項 ${escapeHtml(input.amountLabel)}，謝謝您。`)}
    ${paragraph("下面是本次付款明細，供您核對。")}
  </td></tr>
  ${sectionTitle("付款明細")}
  ${detailCard([
    ["店家名稱", input.storeName],
    ["項目", itemLabel],
    ["金額", input.amountLabel],
    ["付款日期", input.paidDateLabel],
    ["付款方式", input.paymentMethodLabel],
  ])}
  ${sectionTitle("接下來")}
  ${card(`
      <div style="font-size:15px;line-height:1.8;">您的店面將在 24 小時內於 Bezold 上架。</div>
      ${input.bundle ? `<div style="margin-top:8px;font-size:15px;line-height:1.8;">${accelerationNote}</div>` : ""}
      <div style="margin-top:8px;font-size:15px;line-height:1.8;">如有任何問題，或刊登資料需要修改，直接回覆這封信告訴我們就可以。</div>`)}
  ${
    input.bundle
      ? ""
      : card(`
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
        <td style="font-size:12px;letter-spacing:1px;color:${COLOR.accent};">熱門加速包</td>
        <td align="right" style="font-size:22px;font-weight:800;">NT$3,200</td>
      </tr></table>
      <div style="margin-top:10px;font-size:15px;line-height:1.8;">投放 30 天，預估 100 位以上精準的潛在買家看店家資料</div>
      <div style="margin-top:8px;font-size:14px;line-height:1.8;color:${COLOR.muted};">平台只收建置與優化服務費 NT$1,000，其餘 NT$2,200 全部是 Google 廣告費</div>
      <div style="margin-top:8px;font-size:14px;line-height:1.8;color:${COLOR.muted};">圖文及短影片素材免費製作</div>
      <div style="margin-top:16px;" align="center">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
          <td bgcolor="${COLOR.ink}" style="background:${COLOR.ink};border-radius:6px;">
            <a href="${accelerationUrl}" style="display:inline-block;padding:12px 26px;font-size:16px;font-weight:800;color:#ffffff;text-decoration:none;font-family:${FONT};">了解熱門加速包</a>
          </td></tr></table>
      </div>`)
  }
  ${signature(appUrl)}
  ${aboutCard(input.stats)}
  <tr><td style="padding:0 0 28px;"></td></tr>`,
  });

  const text = [
    hello,
    "",
    `我是 Bezold 的 ${SIGNER}。我們已經收到您為「${input.storeName}」頂讓刊登所支付的款項 ${input.amountLabel}，謝謝您。`,
    "",
    "付款明細",
    `店家名稱：${input.storeName}`,
    `項目：${itemLabel}`,
    `金額：${input.amountLabel}`,
    `付款日期：${input.paidDateLabel}`,
    `付款方式：${input.paymentMethodLabel}`,
    "",
    "接下來：您的店面將在 24 小時內於 Bezold 上架。如有任何問題，或刊登資料需要修改，直接回覆這封信告訴我們就可以。",
    "",
    ...(input.bundle
      ? [accelerationNote, ""]
      : [
          "熱門加速包 NT$3,200：投放 30 天，預估 100 位以上精準的潛在買家看店家資料。平台只收建置與優化服務費 NT$1,000，其餘 NT$2,200 全部是 Google 廣告費；圖文及短影片素材免費製作。",
          `了解熱門加速包：${accelerationUrl}`,
          "",
        ]),
    "祝 順利成交！",
    SIGNER,
    "BEZOLD 必售！頂讓創業平台",
    `官方網站 ${appUrl}/`,
    "LINE 客服：bezoldtw",
    ...(input.stats ? ["", statsText(input.stats)] : []),
  ].join("\n");

  return {
    subject: `付款成功：「${input.storeName}」${feeLabel} ${input.amountLabel}`,
    html,
    text,
  };
};

export const listingFeeReminderEmail = (
  input: ListingFeeReminderInput,
): EmailContent => {
  const appUrl = trimSlash(input.appUrl);
  const hello = greeting(input.sellerName);
  const payUrl = escapeHtml(input.payUrl);

  const html = shell({
    preheader: `「${input.storeName}」的刊登費 ${input.amountLabel} 還沒付款，完成後 24 小時內上架。`,
    body: `
  <tr><td style="padding:30px 28px 0;">
    ${paragraph(escapeHtml(hello))}
    ${paragraph(`我是 Bezold 的 ${SIGNER}。我們已經收到「${escapeHtml(input.storeName)}」的頂讓刊登資料，目前還沒有收到 ${escapeHtml(input.amountLabel)} 的刊登費用。完成付款後，您的店面會在 24 小時內於 Bezold 上架。`)}
    ${paragraph("下面是待付款明細與付款方式。")}
  </td></tr>
  ${sectionTitle("待付款明細")}
  ${detailCard([
    ["店家名稱", input.storeName],
    ["項目", "頂讓刊登"],
    ["金額", input.amountLabel],
    ["申請日期", input.listedDateLabel],
  ])}
  ${sectionTitle("線上付款（綠界 ECPay）")}
  ${card(`
      <div style="font-size:15px;line-height:1.8;">商品名稱：<b>Bezold 刊登費</b></div>
      <div style="font-size:15px;line-height:1.8;">金額：<b style="font-size:20px;">${escapeHtml(input.amountLabel)}</b>（一次付費）</div>
      <div style="margin-top:16px;" align="center">${primaryButton(payUrl, `前往付款 ${escapeHtml(input.amountLabel)}`)}</div>
      <div align="center"><img src="${escapeHtml(input.qrImageUrl)}" width="180" height="180" alt="付款 QR code" style="display:block;width:180px;height:180px;border:1.5px solid ${COLOR.ink};border-radius:6px;"></div>
      <div align="center" style="margin-top:6px;font-size:13px;color:${COLOR.muted};">手機掃描也可付款</div>
      <div style="margin-top:18px;font-size:12px;letter-spacing:1px;color:${COLOR.accent};">可用付款方式</div>
      <ul style="margin:8px 0 0;padding-left:20px;font-size:14px;line-height:1.9;">
        ${input.paymentMethods.map((method) => `<li>${escapeHtml(method)}</li>`).join("")}
      </ul>
      <div style="margin-top:12px;font-size:13px;line-height:1.7;color:${COLOR.muted};">付款連結：<a href="${payUrl}" style="color:${COLOR.accent};word-break:break-all;">${payUrl}</a></div>
      <div style="margin-top:16px;font-size:14px;font-weight:800;">如何付款</div>
      <ol style="margin:8px 0 0;padding-left:20px;font-size:14px;line-height:1.9;">
        <li>點擊上方按鈕，或掃描 QR Code。</li>
        <li>選擇付款方式。</li>
        <li>依畫面完成付款。</li>
        <li>付款完成後，您會收到付款成功通知信。</li>
      </ol>
      <div style="margin-top:12px;font-size:13px;line-height:1.7;color:${COLOR.muted};">選擇 ATM 櫃員機時，繳費帳號有效期限為 3 天，請在期限內完成繳費。</div>`)}
  <tr><td style="padding:22px 28px 0;font-size:15px;line-height:1.8;">
    若您已經完成付款，請忽略這封信。<br>
    資料如有需要修改，或有任何問題，直接回覆這封信告訴我們就可以。
  </td></tr>
  ${signature(appUrl)}
  ${aboutCard(input.stats)}
  <tr><td style="padding:0 0 28px;"></td></tr>`,
  });

  const text = [
    hello,
    "",
    `我是 Bezold 的 ${SIGNER}。我們已經收到「${input.storeName}」的頂讓刊登資料，目前還沒有收到 ${input.amountLabel} 的刊登費用。完成付款後，您的店面會在 24 小時內於 Bezold 上架。`,
    "",
    "待付款明細",
    `店家名稱：${input.storeName}`,
    "項目：頂讓刊登",
    `金額：${input.amountLabel}`,
    `申請日期：${input.listedDateLabel}`,
    "",
    `前往付款（綠界 ECPay）：${input.payUrl}`,
    `可用付款方式：${input.paymentMethods.join("、")}`,
    "付款完成後，您會收到付款成功通知信。選擇 ATM 櫃員機時，繳費帳號有效期限為 3 天。",
    "",
    "若您已經完成付款，請忽略這封信。資料如有需要修改，或有任何問題，直接回覆這封信告訴我們就可以。",
    "",
    "祝 順利成交！",
    SIGNER,
    "BEZOLD 必售！頂讓創業平台",
    `官方網站 ${appUrl}/`,
    "LINE 客服：bezoldtw",
    ...(input.stats ? ["", statsText(input.stats)] : []),
  ].join("\n");

  return {
    subject: `「${input.storeName}」刊登費尚未付款`,
    html,
    text,
  };
};
