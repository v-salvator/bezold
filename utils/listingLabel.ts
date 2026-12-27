// * pure text helpers for listing cards — no imports, so tests/unit can load it

export const NEGOTIABLE_SUFFIX = "（可面議）";

/** "NT$ 25 萬（可面議）" → { amount: "NT$ 25 萬", negotiable: true } */
export const splitPriceLabel = (label: string) => {
  const negotiable = label.endsWith(NEGOTIABLE_SUFFIX);
  return {
    amount: negotiable ? label.slice(0, -NEGOTIABLE_SUFFIX.length) : label,
    negotiable,
  };
};

/**
 * One-line store name for small cards. Sellers often add a pitch after the
 * name: 「古亭咖啡廳｜1F＋B1 共 32 坪」 keeps the part before the bar, while
 * 「【板橋｜咖啡店】三鐵共構…」 only loses its brackets — its bar isn't the
 * end of the name.
 */
export const shortStoreName = (name: string) => {
  const trimmed = name.trim();
  if (trimmed.startsWith("【"))
    return trimmed
      .replace(/[【】]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  return trimmed.split(/[｜|]/)[0].trim() || trimmed;
};
