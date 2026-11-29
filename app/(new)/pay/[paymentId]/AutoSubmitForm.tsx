"use client";

import { useEffect, useRef } from "react";
import styles from "./page.module.css";

// * posts the signed AIO fields to ECPay as soon as the page loads. A real
// * top-level form post — ECPay refuses to run inside an iframe.
export default function AutoSubmitForm({
  action,
  fields,
}: {
  action: string;
  fields: Record<string, string>;
}) {
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    formRef.current?.submit();
  }, []);

  return (
    <form ref={formRef} method="post" action={action}>
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <div className={styles.actions}>
        <button type="submit" className={styles.primaryLink}>
          沒有自動跳轉？前往綠界付款
        </button>
      </div>
    </form>
  );
}
