// * relative imports: tests/unit runs this file with plain `node --test`
import {
  ACQUISITION_SOURCE_OTHER,
  ACQUISITION_SOURCE_OTHER_MAX,
  type AcquisitionSource,
  isAcquisitionSource,
} from "../constant/acquisitionSource.ts";

// * the /sell form's answer to 「您從哪裡知道 Bezold？」, as typed
export interface AcquisitionSourceFields {
  acquisitionSource: string; // * "" until chosen
  acquisitionSourceOther: string;
}

export const emptyAcquisitionSourceFields = (): AcquisitionSourceFields => ({
  acquisitionSource: "",
  acquisitionSourceOther: "",
});

// * the error to show, or null when the answer can be submitted
export function validateAcquisitionSource(
  fields: AcquisitionSourceFields,
): string | null {
  if (!isAcquisitionSource(fields.acquisitionSource)) {
    return "請選擇您從哪裡知道 Bezold";
  }
  if (fields.acquisitionSource !== ACQUISITION_SOURCE_OTHER) return null;
  const otherText = fields.acquisitionSourceOther.trim();
  if (!otherText) return "請填寫您從哪裡知道 Bezold";
  if (otherText.length > ACQUISITION_SOURCE_OTHER_MAX) {
    return `「其他」請在 ${ACQUISITION_SOURCE_OTHER_MAX} 字以內`;
  }
  return null;
}

// * what the listing stores: the other text only for 其他, else "" (never
// * undefined — Firestore rejects it). Call after validateAcquisitionSource.
export function acquisitionSourceWriteFields(fields: AcquisitionSourceFields): {
  acquisitionSource: AcquisitionSource;
  acquisitionSourceOther: string;
} {
  const acquisitionSource = fields.acquisitionSource as AcquisitionSource;
  return {
    acquisitionSource,
    acquisitionSourceOther:
      acquisitionSource === ACQUISITION_SOURCE_OTHER
        ? fields.acquisitionSourceOther.trim()
        : "",
  };
}
