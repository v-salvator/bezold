"use client";

import FormField from "@/components/refactored/FormField";
import {
  ACQUISITION_SOURCES,
  ACQUISITION_SOURCE_OTHER,
  ACQUISITION_SOURCE_OTHER_MAX,
} from "@/constant/acquisitionSource";
import type { AcquisitionSourceFields } from "@/utils/acquisitionSource";
import styles from "./storeForm.module.css";

// * 「您從哪裡知道 Bezold？」 — required on /sell, editable in admin. Choosing
// * 其他 reveals a text input for the seller's own answer.
export default function AcquisitionSourceField({
  value,
  onChange,
}: {
  value: AcquisitionSourceFields;
  onChange: (next: AcquisitionSourceFields) => void;
}) {
  return (
    <>
      <div className={styles.field}>
        <label className={styles.label} htmlFor="acquisitionSource">
          您從哪裡知道 Bezold？
        </label>
        <select
          id="acquisitionSource"
          className={styles.select}
          value={value.acquisitionSource}
          onChange={(event) =>
            onChange({ ...value, acquisitionSource: event.target.value })
          }
        >
          <option value="">請選擇</option>
          {ACQUISITION_SOURCES.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>

      {value.acquisitionSource === ACQUISITION_SOURCE_OTHER && (
        <FormField
          id="acquisitionSourceOther"
          label="請說明"
          placeholder="例：Dcard、親友的社團"
          maxLength={ACQUISITION_SOURCE_OTHER_MAX}
          value={value.acquisitionSourceOther}
          onChange={(event) =>
            onChange({ ...value, acquisitionSourceOther: event.target.value })
          }
        />
      )}
    </>
  );
}
