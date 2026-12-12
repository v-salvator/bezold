// * 「您從哪裡知道 Bezold？」 on /sell (issue #136). No imports: utils/storeCsv.ts
// * reads the labels, and tests/unit runs it with plain `node --test`.
// * The values are also listed in firestore.rules hasValidAcquisitionSource():
// * change them together.
export const ACQUISITION_SOURCES = [
  { value: "google_search", label: "Google 搜尋" },
  { value: "google_ads", label: "Google 廣告" },
  { value: "threads", label: "Threads" },
  { value: "facebook", label: "Facebook" },
  { value: "friend", label: "朋友介紹" },
  { value: "ai_tool", label: "ChatGPT 或 AI 工具" },
  { value: "other", label: "其他" },
] as const;

export type AcquisitionSource = (typeof ACQUISITION_SOURCES)[number]["value"];

export const ACQUISITION_SOURCE_OTHER: AcquisitionSource = "other";

// * also in firestore.rules
export const ACQUISITION_SOURCE_OTHER_MAX = 100;

export const isAcquisitionSource = (
  value: unknown,
): value is AcquisitionSource =>
  ACQUISITION_SOURCES.some((option) => option.value === value);

// * "" for a missing or unknown value (listings from before the question)
export const acquisitionSourceLabel = (value: string | undefined): string =>
  ACQUISITION_SOURCES.find((option) => option.value === value)?.label ?? "";
