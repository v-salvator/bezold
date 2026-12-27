import styles from "./FormField.module.css";
import { cn } from "@/lib/utils";

export default function FormField({
  id,
  label,
  type = "text",
  placeholder,
  autoComplete,
  maxLength,
  value,
  onChange,
  onBlur,
  suffix,
  hint,
}: {
  id: string;
  label: React.ReactNode;
  type?: "text" | "email" | "password";
  placeholder?: string;
  autoComplete?: string;
  maxLength?: number;
  value?: string;
  onChange?: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onBlur?: (e: React.FocusEvent<HTMLInputElement>) => void;
  suffix?: React.ReactNode;
  hint?: string;
}) {
  return (
    <div className={styles.field}>
      <label className={styles.label} htmlFor={id}>
        {label}
      </label>
      <div className={styles.inputWrap}>
        <input
          className={cn(styles.input, suffix && styles.inputWithSuffix)}
          id={id}
          type={type}
          placeholder={placeholder}
          autoComplete={autoComplete}
          maxLength={maxLength}
          value={value}
          onChange={onChange}
          onBlur={onBlur}
        />
        {suffix && <div className={styles.suffix}>{suffix}</div>}
      </div>
      {hint && <p className={styles.hint}>{hint}</p>}
    </div>
  );
}
