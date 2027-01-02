import { STORE_CATEGORY } from "../types/StoreCategory.ts";

// 開店人格測驗 (/quiz) — questions, results and illustration palettes.
// * copy is taken verbatim from the prototype in issue #134: do not reword it
// * here without marketing's sign-off. Plain data with relative imports, so
// * `node --test` and the OG render script can load it.

// * tie-break order: on equal scores the earlier type wins
export const QUIZ_TYPES = ["night", "slow", "cash", "craft", "scale"] as const;

export type QuizType = (typeof QUIZ_TYPES)[number];

// * questions 7–9 also record the chosen option's label
export type QuizAnswerKey = "budget" | "store_type" | "region";

export interface QuizOption {
  label: string;
  // * each listed type gets +1; empty for the region question
  types: QuizType[];
}

export interface QuizQuestion {
  question: string;
  key?: QuizAnswerKey;
  options: QuizOption[];
}

// * one extra drawing per shop, from the prototype's palette flags
export type ShopMotif =
  "stars" | "plant" | "menu" | "noren" | "multi" | "shutter";

export interface ShopPalette {
  sky: string;
  wall: string;
  side: string;
  awning: string;
  awningAlt: string;
  sign: string;
  signInk: string;
  glow: string;
  door: string;
  ground: string;
  motif: ShopMotif;
}

export interface QuizResultCopy {
  number: string;
  name: string;
  // * text on the shop sign in the illustration
  sign: string;
  tagline: string;
  description: string;
  fitStores: string[];
  strength: string;
  pitfall: string;
  askBeforeBuying: string[];
  palette: ShopPalette;
}

export const QUIZ_QUESTIONS: QuizQuestion[] = [
  {
    question: "週六早上 7 點，你最想在哪裡？",
    options: [
      { label: "還在睡，昨晚跟朋友聊到兩點", types: ["night"] },
      { label: "窗邊煮一壺手沖，翻幾頁書", types: ["slow"] },
      { label: "早餐店已經出了第一百份單", types: ["cash"] },
      { label: "揉麵團、試一個新配方", types: ["craft"] },
      { label: "觀察排隊名店的動線怎麼排", types: ["scale"] },
    ],
  },
  {
    question: "存款突然多了 100 萬，你第一個念頭是？",
    options: [
      { label: "找一間現成有客人的店直接接", types: ["cash"] },
      { label: "先開一間，賺了再開第二間", types: ["scale"] },
      { label: "去日本學一門手藝", types: ["craft"] },
      { label: "先放著，等一個對的空間", types: ["slow"] },
    ],
  },
  {
    question: "朋友說他要辭職開店，你的反應是？",
    options: [
      { label: "「算我一份，週末我去幫你顧」", types: ["night"] },
      { label: "「先給我看你的損益表」", types: ["scale"] },
      { label: "「你的招牌菜是什麼？」", types: ["craft"] },
      { label: "「店名想好了嗎？我幫你想 logo」", types: ["slow"] },
    ],
  },
  {
    question: "你最受不了哪一種日子？",
    options: [
      { label: "一整天沒跟人講到話", types: ["night"] },
      { label: "很忙，卻不知道今天到底賺多少", types: ["cash"] },
      { label: "每天重複做一模一樣的事", types: ["scale"] },
      { label: "做出來的東西連自己都不滿意", types: ["craft"] },
    ],
  },
  {
    question: "你心中的理想客人是？",
    options: [
      { label: "下班來喝一杯、順便聊心事的熟客", types: ["night"] },
      { label: "會拍照、願意為氛圍多付一點的人", types: ["slow"] },
      { label: "趕時間、買了就走的上班族", types: ["cash"] },
      { label: "專程來排隊、吃得出差別的人", types: ["craft"] },
    ],
  },
  {
    question: "你能接受的工作節奏是？",
    options: [
      { label: "清晨 5 點開工，下午就收", types: ["cash"] },
      { label: "傍晚 6 點才開門，做到凌晨", types: ["night"] },
      { label: "時間彈性，每週固定公休", types: ["slow"] },
      { label: "看當天食材決定今天賣什麼", types: ["craft"] },
      { label: "不一定要在店裡，看報表就好", types: ["scale"] },
    ],
  },
  {
    question: "你手上能拿出來接店的錢，大概是？",
    key: "budget",
    options: [
      { label: "50 萬以下", types: ["cash"] },
      { label: "50 到 150 萬", types: ["night", "slow"] },
      { label: "150 到 300 萬", types: ["craft"] },
      { label: "300 萬以上", types: ["scale"] },
    ],
  },
  {
    question: "如果現在就能接一間，你最想接？",
    key: "store_type",
    options: [
      { label: "餐飲：小吃、餐廳、熱炒", types: ["night", "cash"] },
      { label: "飲品：咖啡、手搖", types: ["slow", "cash"] },
      { label: "烘焙甜點", types: ["craft"] },
      { label: "零售或服務：選物、門市", types: ["slow", "scale"] },
      // * last, because answers are saved by position
      { label: "美業：美髮、美甲、美容", types: ["slow", "scale"] },
    ],
  },
  {
    question: "你想把店開在哪裡？",
    key: "region",
    options: [
      { label: "雙北", types: [] },
      { label: "桃竹苗", types: [] },
      { label: "台中彰化", types: [] },
      { label: "台南高雄及其他", types: [] },
    ],
  },
  {
    question: "開店這件事，對你來說最像？",
    options: [
      { label: "一個大家可以回來的地方", types: ["night"] },
      { label: "一種我想要的生活方式", types: ["slow"] },
      { label: "一份穩定進帳的現金流", types: ["cash"] },
      { label: "一門把手藝做到極致的功課", types: ["craft"] },
      { label: "一個可以複製放大的事業", types: ["scale"] },
    ],
  },
];

export const QUIZ_RESULTS: Record<QuizType, QuizResultCopy> = {
  night: {
    number: "01",
    name: "深夜食堂型",
    sign: "深夜食堂",
    tagline: "你的店，是城市的客廳",
    description:
      "你要的不只是生意，是一個大家下班後會想回來的地方。你記得熟客的名字跟他們的口味，店裡的氣氛有一大半是靠你撐起來的。",
    fitStores: ["居酒屋", "熱炒", "宵夜小吃", "小酒館", "關東煮"],
    strength: "熟客黏著度高，口碑會自己長。只要做出一群常客，生意就很穩。",
    pitfall:
      "你最常低估的是「人力和排班」。夜班時薪高、人難留，你一請假店就撐不住。另外，噪音、油煙跟鄰居關係也是夜間店常見的雷。",
    askBeforeBuying: [
      "前店主的熟客，換老闆後還會來嗎？",
      "租約或大樓管委會對營業時間有沒有限制？",
    ],
    palette: {
      sky: "#1c1a17",
      wall: "#3a3631",
      side: "#2a2723",
      awning: "#b33a1d",
      awningAlt: "#f6f2e9",
      sign: "#b33a1d",
      signInk: "#ffffff",
      glow: "#e6b833",
      door: "#5a2a1c",
      ground: "#2a2723",
      motif: "stars",
    },
  },
  slow: {
    number: "02",
    name: "慢活質感型",
    sign: "日常 選物",
    tagline: "你賣的是一種生活方式",
    description:
      "你對空間、光線、杯子的重量都有意見。你的店不一定最大，但會是客人願意專程來、拍照、待一整個下午的地方。",
    fitStores: ["咖啡店", "選物店", "甜點店", "花店", "早午餐"],
    strength: "品牌感強，客單價拉得上去，社群上很容易被分享。",
    pitfall:
      "你最常低估的是「裝潢回本期」和坪效。氛圍很貴，翻桌很慢；平日下午沒人的時候，房租照樣一天一天在跑。",
    askBeforeBuying: [
      "現有裝潢和設備能留下多少？重做要多少錢？",
      "平日下午兩點到五點，大概有多少客人？",
    ],
    palette: {
      sky: "#cfdccb",
      wall: "#f6f2e9",
      side: "#e0d6bc",
      awning: "#2a6f4d",
      awningAlt: "#f6f2e9",
      sign: "#2a6f4d",
      signInk: "#f6f2e9",
      glow: "#f3dc9a",
      door: "#8a6a4c",
      ground: "#a9bca3",
      motif: "plant",
    },
  },
  cash: {
    number: "03",
    name: "現金流戰士型",
    sign: "早安 手搖",
    tagline: "翻桌率是你的浪漫",
    description:
      "你不怕早起、不怕忙，最在意的是每天收銀機裡的數字。動線、出餐速度、備料量，你一看就知道哪裡可以再快一點。",
    fitStores: ["手搖飲", "早餐店", "便當自助餐", "雞排鹽酥雞", "加盟小店"],
    strength: "現金流快、模式清楚，成熟商圈裡的好店接手後很快能上軌道。",
    pitfall:
      "你最常低估的是「原物料漲價會吃掉毛利」，還有加盟合約能不能轉讓、要不要再付一次加盟金。生意好看的是營收，活下來看的是毛利。",
    askBeforeBuying: [
      "最近 6 個月的營收有沒有大起大落？",
      "如果是加盟店，總部同意轉讓嗎？要另外付費嗎？",
    ],
    palette: {
      sky: "#e6b833",
      wall: "#ffffff",
      side: "#ece5d3",
      awning: "#b33a1d",
      awningAlt: "#ffffff",
      sign: "#b33a1d",
      signInk: "#ffffff",
      glow: "#fbefc4",
      door: "#3a3631",
      ground: "#c99c26",
      motif: "menu",
    },
  },
  craft: {
    number: "04",
    name: "職人匠心型",
    sign: "手作 麵屋",
    tagline: "把一件事做到極致",
    description:
      "你寧可菜單只有五樣，每一樣都做到讓人記住。客人吃得出差別、願意排隊，你就覺得一切都值得。",
    fitStores: ["拉麵店", "烘焙坊", "甜點工作室", "麵店小館", "手作專門店"],
    strength: "產品力就是護城河，招牌品項做出名，客人會跟著你走。",
    pitfall:
      "你最常低估的是「設備折舊和維修」，還有產能上限：只有你做得出來，店就只能長到你一個人的大小。",
    askBeforeBuying: [
      "爐具、烤箱、冷凍設備用幾年了？還有沒有保固？",
      "排油煙、排水、瓦斯管線合不合規？",
    ],
    palette: {
      sky: "#ece5d3",
      wall: "#6b4a32",
      side: "#57391f",
      awning: "#b33a1d",
      awningAlt: "#b33a1d",
      sign: "#f6f2e9",
      signInk: "#1c1a17",
      glow: "#e6b833",
      door: "#2a1c12",
      ground: "#e0d6bc",
      motif: "noren",
    },
  },
  scale: {
    number: "05",
    name: "連鎖擴張型",
    sign: "第 2 號店",
    tagline: "第一間店，只是起點",
    description:
      "你看店的眼光像投資人：這間店能不能複製？不靠老闆在場也能跑嗎？你想要的是一套能放大的系統，而不只是一份工作。",
    fitStores: [
      "加盟分店",
      "多店經營",
      "連鎖品牌分店",
      "標準化餐飲",
      "服務業門市",
    ],
    strength: "有 SOP 和數字思維，接手成熟店後最有機會很快開第二間。",
    pitfall:
      "你最常低估的是「管理成本」。第二間店的店長，比第一間店的裝潢還難找；人一換，品質就會掉。",
    askBeforeBuying: [
      "這間店不靠前店主在場，也能正常營運嗎？",
      "SOP、進貨商、員工名單有沒有寫下來、能不能交接？",
    ],
    palette: {
      sky: "#e0d6bc",
      wall: "#ffffff",
      side: "#ece5d3",
      awning: "#1c1a17",
      awningAlt: "#f6f2e9",
      sign: "#1c1a17",
      signInk: "#e6b833",
      glow: "#f6f2e9",
      door: "#3a3631",
      ground: "#cfc8b8",
      motif: "multi",
    },
  },
};

// * the intro card: a shuttered shop with a 頂讓 notice
export const INTRO_PALETTE: ShopPalette = {
  sky: "#ece5d3",
  wall: "#ffffff",
  side: "#e0d6bc",
  awning: "#b33a1d",
  awningAlt: "#f6f2e9",
  sign: "#b33a1d",
  signInk: "#ffffff",
  glow: "#fbefc4",
  door: "#3a3631",
  ground: "#cfc8b8",
  motif: "shutter",
};

// * quiz answers → buyer club / store-list filters. Only exact mappings: an
// * answer that spans several categories or budget ranges maps to nothing,
// * and the region question never maps (a region spans several 縣市).
// * Values are STORE_CATEGORY values and amountItems keys.
export const QUIZ_CATEGORY_BY_STORE_TYPE: Record<string, string> = {
  "餐飲：小吃、餐廳、熱炒": STORE_CATEGORY.RESTAURANT,
  "飲品：咖啡、手搖": STORE_CATEGORY.RESTAURANT,
  烘焙甜點: STORE_CATEGORY.RESTAURANT,
  "美業：美髮、美甲、美容": STORE_CATEGORY.BEAUTY,
};

export const QUIZ_BUDGET_KEY_BY_BUDGET: Record<string, string> = {
  "50 萬以下": "0-50",
  "300 萬以上": "200-",
};
