"use client";
import { Button as AntButton, Tag } from "antd";
import dayjs from "dayjs";
import { STORE_STATUS, type Store } from "@/types";
import {
  ACCELERATION_PLANS,
  type AccelerationPlan,
} from "@/constant/acceleration";
import { MARQUEE_STATE, marqueeWindow } from "@/utils/marquee";

const formatDay = (date: Date) => dayjs(date).format("YYYY-MM-DD");
// * 基礎加速包 → 基礎
const shortName = (plan: AccelerationPlan) => plan.name.replace("加速包", "");

/**
 * Store List drawer 跑馬燈 section. 熱門加速包 bought with the listing runs by
 * itself; a 加速包 paid through the Google Form is switched on here.
 */
export function MarqueeSection({
  store,
  switching,
  onChange,
}: {
  store: Store;
  switching: boolean;
  /** A plan switches it on for that plan's days; null switches it off. */
  onChange: (store: Store, plan: AccelerationPlan | null) => void;
}) {
  const period = marqueeWindow(store);
  const approved = store.status === STORE_STATUS.APPROVED;
  const running = period.state === MARQUEE_STATE.RUNNING;
  const switchedPlan = ACCELERATION_PLANS.find(
    ({ id }) => id === store.marquee?.plan,
  );

  if (period.state === MARQUEE_STATE.WAITING)
    return (
      <p className="m-0">
        熱門加速包已付款，上架後自動顯示 {period.daysLeft} 天
      </p>
    );

  if (running)
    return (
      <div className="flex flex-col items-start gap-[10px]">
        <div>
          <Tag color={approved ? "volcano" : "default"}>
            跑馬燈・剩 {period.daysLeft} 天
          </Tag>
          {period.source === "bundle"
            ? "隨刊登購買的熱門加速包"
            : switchedPlan?.name}
        </div>
        <div>
          {formatDay(period.startsAt!)} 至 {formatDay(period.endsAt!)}
        </div>
        {!approved && <div>目前不是上架狀態，不會顯示；天數照算</div>}
        {period.source === "switch" && (
          <AntButton
            danger
            loading={switching}
            onClick={() => onChange(store, null)}
          >
            關閉
          </AntButton>
        )}
      </div>
    );

  return (
    <div className="flex flex-col gap-[10px]">
      <div>
        {period.state === MARQUEE_STATE.ENDED
          ? `已結束（${formatDay(period.endsAt!)}）`
          : "未開啟"}
        {approved
          ? "。收到加速包表單的款項後，選擇方案開啟："
          : "。上架後才能開啟"}
      </div>
      <div className="flex flex-wrap gap-[8px]">
        {ACCELERATION_PLANS.map((plan) => (
          <AntButton
            key={plan.id}
            disabled={!approved}
            loading={switching}
            onClick={() => onChange(store, plan)}
          >
            {shortName(plan)} {plan.marqueeDays} 天
          </AntButton>
        ))}
      </div>
    </div>
  );
}
