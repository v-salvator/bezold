"use client";
import { Alert, Button as AntButton, Descriptions, Tag } from "antd";
import dayjs from "dayjs";
import type { Store } from "@/types";
import { planAmount } from "@/constant/payment";
import {
  ACCELERATION_STATE,
  LISTING_FEE_STATE,
  type ListingFeeState,
  accelerationLabel,
  accelerationWindow,
  listingFeeState,
  paymentTypeLabel,
} from "@/utils/payment";

const FEE_TAG: Record<ListingFeeState, { label: string; color: string }> = {
  [LISTING_FEE_STATE.UNPAID]: { label: "未付款", color: "red" },
  [LISTING_FEE_STATE.AWAITING_PAYMENT]: { label: "待繳費", color: "gold" },
  [LISTING_FEE_STATE.PAID]: { label: "已付款", color: "green" },
  [LISTING_FEE_STATE.WAIVED]: { label: "免付款", color: "blue" },
  [LISTING_FEE_STATE.EXEMPT]: { label: "12/1 前", color: "default" },
};

const ACCELERATION_TAG_COLOR = {
  [ACCELERATION_STATE.WAITING]: "orange",
  [ACCELERATION_STATE.RUNNING]: "volcano",
  [ACCELERATION_STATE.ENDED]: "default",
};

// * 熱門加速包 bought with the listing: the admin starts the ads and 置頂 by
// * hand, so the tag says whether the 30 days have started and what is left
export function AccelerationTag({ store }: { store: Store }) {
  if (!store.acceleration) return null;
  const period = accelerationWindow({
    approvedTime: store.approvedTime,
    paidAt: store.acceleration.paidAt,
  });
  return (
    <Tag color={ACCELERATION_TAG_COLOR[period.state]}>
      {accelerationLabel(period)}
    </Tag>
  );
}

/** Store List 付款 column. */
export function ListingFeeCell({ store }: { store: Store }) {
  const { label, color } = FEE_TAG[listingFeeState(store)];
  return (
    <span className="inline-flex flex-wrap gap-y-[4px]">
      <Tag color={color}>{label}</Tag>
      <AccelerationTag store={store} />
    </span>
  );
}

/** Store List drawer 刊登費 section: what was paid, or waive it. */
export function ListingFeeSection({
  store,
  waiving,
  onWaive,
  extraActions,
}: {
  store: Store;
  waiving: boolean;
  onWaive: (store: Store) => void;
  /** 重新查詢付款 / 寄送付款提醒, supplied by the list page. */
  extraActions?: React.ReactNode;
}) {
  const state = listingFeeState(store);
  const fee = store.listingFee;
  const info = fee?.paymentInfo;
  const owed =
    state === LISTING_FEE_STATE.UNPAID ||
    state === LISTING_FEE_STATE.AWAITING_PAYMENT;

  return (
    <div className="flex flex-col gap-[10px]">
      <Descriptions
        column={1}
        size="small"
        labelStyle={{ width: 88 }}
        items={[
          {
            key: "state",
            label: "狀態",
            children: <ListingFeeCell store={store} />,
          },
          ...(state === LISTING_FEE_STATE.PAID
            ? [
                {
                  key: "paid",
                  label: "付款",
                  children: `NT$${planAmount(fee?.plan).toLocaleString()} · ${
                    paymentTypeLabel(fee?.paymentType) || "—"
                  } · ${
                    fee?.paidAt
                      ? dayjs(fee.paidAt).format("YYYY-MM-DD HH:mm")
                      : "—"
                  }`,
                },
              ]
            : []),
          ...(state === LISTING_FEE_STATE.AWAITING_PAYMENT && info
            ? [
                {
                  key: "code",
                  label: "繳費資訊",
                  children: info.account
                    ? `${paymentTypeLabel(info.paymentType)} ${info.bankCode} ${info.account}`
                    : `${paymentTypeLabel(info.paymentType)} ${info.paymentNo ?? ""}`,
                },
                { key: "expire", label: "繳費期限", children: info.expireDate },
              ]
            : []),
          ...(fee?.paymentId
            ? [{ key: "paymentId", label: "付款編號", children: fee.paymentId }]
            : []),
          ...(store.acceleration
            ? [
                {
                  key: "acceleration",
                  label: "熱門加速包",
                  children: <AccelerationPeriod store={store} />,
                },
              ]
            : []),
          ...(store.listingFeeReminder
            ? [
                {
                  key: "reminder",
                  label: "提醒信",
                  children: `${store.listingFeeReminder.sentCount ?? 0} 封${
                    store.listingFeeReminder.lastSentAt
                      ? ` · 最後 ${dayjs(store.listingFeeReminder.lastSentAt).format("YYYY-MM-DD HH:mm")}`
                      : ""
                  }${
                    store.listingFeeReminder.lastError === "no_email"
                      ? " · 帳號沒有 Email，無法寄送"
                      : store.listingFeeReminder.lastError
                        ? " · 上次寄送失敗"
                        : ""
                  }`,
                },
              ]
            : []),
        ]}
      />

      {owed && (
        <Alert
          type="warning"
          showIcon
          message="尚未付刊登費，不能通過審核。如需例外放行，請先設為免付款。"
        />
      )}

      {(owed || extraActions) && (
        <div className="flex flex-wrap gap-[8px]">
          {owed && (
            <AntButton loading={waiving} onClick={() => onWaive(store)}>
              免付款
            </AntButton>
          )}
          {extraActions}
        </div>
      )}
    </div>
  );
}

// * 熱門加速包 dates: 30 days from the later of approval and payment
function AccelerationPeriod({ store }: { store: Store }) {
  if (!store.acceleration) return null;
  const period = accelerationWindow({
    approvedTime: store.approvedTime,
    paidAt: store.acceleration.paidAt,
  });
  const format = (date: Date) => dayjs(date).format("YYYY-MM-DD");
  return (
    <span>
      {period.startsAt && period.endsAt
        ? `${format(period.startsAt)} 至 ${format(period.endsAt)} · `
        : "上架後開始 30 天 · "}
      {accelerationLabel(period)}
      ・投放與置頂請手動開始
    </span>
  );
}
