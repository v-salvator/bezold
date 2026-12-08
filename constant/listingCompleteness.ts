// * the /my-listings 刊登完整度 checklist: what each item says and which edit
// * field it links to. Thresholds are tunable here; the scoring lives in
// * utils/listingCompleteness.ts. No runtime `@/` imports (tests/unit).

export const COMPLETENESS_PHOTO_MIN = 3;
export const COMPLETENESS_SCREENSHOT_MIN = 1;
export const COMPLETENESS_DESCRIPTION_MIN = 50;

export type CompletenessKey =
  | "images"
  | "screenshots"
  | "price"
  | "description"
  | "areaPing"
  | "monthlyRent"
  | "operatingYears"
  | "monthlyRevenue";

export interface CompletenessItemCopy {
  key: CompletenessKey;
  /** the missing item, as a task */
  label: string;
  /** why it is worth doing */
  why: string;
  /** the 「✓ 已完成：…」 list */
  shortLabel: string;
  /** the edit form's field id, for /my-listings/edit/{id}#anchor */
  anchor: string;
}

const PRICE: CompletenessItemCopy = {
  key: "price",
  label: "填寫頂讓金",
  why: "買家用預算篩選，有填價格才會出現在結果裡",
  shortLabel: "頂讓金",
  anchor: "price",
};

export const PHYSICAL_COMPLETENESS_ITEMS: CompletenessItemCopy[] = [
  {
    key: "images",
    label: "上傳店面照片",
    why: `至少 ${COMPLETENESS_PHOTO_MIN} 張，買家第一眼看的就是照片`,
    shortLabel: "店面照片",
    anchor: "images",
  },
  PRICE,
  {
    key: "description",
    label: "補充營業狀況與頂讓原因",
    why: "買家最常問的兩件事，寫清楚可以少回很多訊息",
    shortLabel: "店面描述",
    anchor: "description",
  },
  {
    key: "areaPing",
    label: "填寫坪數",
    why: "買家會先看空間夠不夠用",
    shortLabel: "坪數",
    anchor: "areaPing",
  },
  {
    key: "monthlyRent",
    label: "填寫月租金",
    why: "租金是買家算成本的第一步",
    shortLabel: "月租金",
    anchor: "monthlyRent",
  },
];

export const DIGITAL_COMPLETENESS_ITEMS: CompletenessItemCopy[] = [
  {
    key: "screenshots",
    label: "上傳營收與數據截圖",
    why: "Bezold 要用截圖核對資料，沒有截圖無法審核上架",
    shortLabel: "營收截圖",
    anchor: "screenshots",
  },
  PRICE,
  {
    key: "description",
    label: "補充資產介紹",
    why: "寫清楚經營方式和頂讓原因，買家更願意付解鎖費",
    shortLabel: "資產介紹",
    anchor: "description",
  },
  {
    key: "operatingYears",
    label: "填寫經營年數",
    why: "買家用經營時間判斷穩不穩定",
    shortLabel: "經營年數",
    anchor: "operatingYears",
  },
  {
    key: "monthlyRevenue",
    label: "填寫平均月營收",
    why: "買家最先比較的數字",
    shortLabel: "平均月營收",
    anchor: "monthlyRevenue",
  },
];
