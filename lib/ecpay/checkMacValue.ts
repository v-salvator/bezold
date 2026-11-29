// * ECPay CheckMacValue (CMV-SHA256), used by AIO checkout, its notifications
// * and QueryTradeInfo. Mirrors the official PHP SDK (CheckMacValueService +
// * UrlService::ecpayUrlEncode). Server-only. No `@/` imports, so a plain
// * `node` script can check it against ECPay's test vectors.
import { createHash, timingSafeEqual } from "node:crypto";

export type EcpayParams = Record<string, string>;

// * PHP urlencode → lowercase → put back the characters .NET leaves unencoded
const DOTNET_RESTORED: [string, string][] = [
  ["%2d", "-"],
  ["%5f", "_"],
  ["%2e", "."],
  ["%21", "!"],
  ["%2a", "*"],
  ["%28", "("],
  ["%29", ")"],
];

export const ecpayUrlEncode = (source: string) => {
  // * encodeURIComponent leaves ! ' ( ) * ~ alone and writes spaces as %20;
  // * PHP urlencode encodes all of them and writes spaces as +
  const phpEncoded = encodeURIComponent(source)
    .replace(/%20/g, "+")
    .replace(/[!'()*~]/g, (character) =>
      `%${character.charCodeAt(0).toString(16)}`.toUpperCase(),
    );
  return DOTNET_RESTORED.reduce(
    (encoded, [code, character]) => encoded.split(code).join(character),
    phpEncoded.toLowerCase(),
  );
};

// * PHP strcasecmp order: compare lowercased keys by code unit, not locale
const byKeyIgnoringCase = (left: string, right: string) => {
  const leftKey = left.toLowerCase();
  const rightKey = right.toLowerCase();
  if (leftKey === rightKey) return 0;
  return leftKey < rightKey ? -1 : 1;
};

export const generateCheckMacValue = (
  params: EcpayParams,
  hashKey: string,
  hashIv: string,
) => {
  const query = Object.keys(params)
    .filter((key) => key !== "CheckMacValue")
    .sort(byKeyIgnoringCase)
    .map((key) => `${key}=${params[key]}`)
    .join("&");
  const source = `HashKey=${hashKey}&${query}&HashIV=${hashIv}`;
  return createHash("sha256")
    .update(ecpayUrlEncode(source), "utf8")
    .digest("hex")
    .toUpperCase();
};

export const verifyCheckMacValue = (
  params: EcpayParams,
  hashKey: string,
  hashIv: string,
) => {
  const received = Buffer.from((params.CheckMacValue ?? "").toUpperCase());
  const expected = Buffer.from(generateCheckMacValue(params, hashKey, hashIv));
  return (
    received.length === expected.length && timingSafeEqual(received, expected)
  );
};
