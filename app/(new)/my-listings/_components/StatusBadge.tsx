import { STORE_STATUS, type StoreStatus } from "@/types";
import { cn } from "@/lib/utils";
import styles from "./StatusBadge.module.css";

const STATUS_LABEL: Record<StoreStatus, string> = {
  [STORE_STATUS.PENDING]: "審核中",
  [STORE_STATUS.APPROVED]: "刊登中",
  [STORE_STATUS.REJECTED]: "未通過",
  [STORE_STATUS.SOLD]: "已頂讓",
  // * an admin pulled the listing back to rework it
  [STORE_STATUS.DRAFT]: "整理中",
};

const STATUS_CLASS: Record<StoreStatus, string> = {
  [STORE_STATUS.PENDING]: styles.pending,
  [STORE_STATUS.APPROVED]: styles.approved,
  [STORE_STATUS.REJECTED]: styles.rejected,
  [STORE_STATUS.SOLD]: styles.sold,
  [STORE_STATUS.DRAFT]: styles.draft,
};

// * `unpaid`: the 刊登費 is still owed, which matters more than review
export default function StatusBadge({
  status,
  unpaid = false,
}: {
  status: StoreStatus;
  unpaid?: boolean;
}) {
  return (
    <span
      className={cn(
        styles.badge,
        unpaid ? styles.unpaid : STATUS_CLASS[status],
      )}
    >
      {unpaid ? "待付款" : STATUS_LABEL[status]}
    </span>
  );
}
