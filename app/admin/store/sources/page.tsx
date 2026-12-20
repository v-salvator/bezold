"use client";
import { useEffect, useMemo, useState } from "react";
import { Alert, DatePicker, Table, type TableProps } from "antd";
import dayjs, { type Dayjs } from "dayjs";
import { useAdminAuth } from "@/hooks";
import { authedFetch } from "@/lib/authedFetch";
import type { ListingSourcesResponse } from "@/types";
import { LISTING_PLAN, planAmount } from "@/constant/payment";
import {
  type ListingSourceRange,
  type SourceSummaryRow,
  defaultListingSourceRange,
  summarizeListingSources,
} from "@/utils/listingSources";

const DAY_FORMAT = "YYYY-MM-DD";
const EMPTY = "—";

const formatMoney = (value: number | null) =>
  value === null ? EMPTY : `NT$${Math.round(value).toLocaleString()}`;

const formatPercent = (value: number | null) =>
  value === null ? EMPTY : `${(value * 100).toFixed(1)}%`;

// * keeps short headers like 退款 on one line in narrow columns
const header = (text: string) => (
  <span className="whitespace-nowrap">{text}</span>
);

const SUMMARY_COLUMNS: TableProps<SourceSummaryRow>["columns"] = [
  { title: header("來源"), dataIndex: "label", key: "label" },
  {
    title: header("送出刊登數"),
    dataIndex: "submitted",
    key: "submitted",
    align: "right",
  },
  {
    title: header("付費刊登數"),
    dataIndex: "paid",
    key: "paid",
    align: "right",
  },
  {
    title: header("付費率"),
    key: "paidRate",
    align: "right",
    render: (_, row) => formatPercent(row.paidRate),
  },
  {
    title: header(
      `單刊登 NT$${planAmount(LISTING_PLAN.LISTING).toLocaleString()}`,
    ),
    dataIndex: "listingPlanCount",
    key: "listingPlanCount",
    align: "right",
  },
  {
    title: header(
      `刊登＋加速包 NT$${planAmount(LISTING_PLAN.BUNDLE).toLocaleString()}`,
    ),
    dataIndex: "bundleCount",
    key: "bundleCount",
    align: "right",
  },
  {
    title: header("退款"),
    key: "refunded",
    align: "right",
    render: (_, row) => (row.refunded ? formatMoney(row.refunded) : EMPTY),
  },
  {
    title: header("實收金額"),
    key: "revenue",
    align: "right",
    render: (_, row) => formatMoney(row.revenue),
  },
  {
    title: header("平均客單價"),
    key: "averageOrder",
    align: "right",
    render: (_, row) => formatMoney(row.averageOrder),
  },
  {
    title: header("占比"),
    key: "share",
    align: "right",
    render: (_, row) => formatPercent(row.share),
  },
];

export default function ListingSourcesPage() {
  const { idToken } = useAdminAuth();
  const [data, setData] = useState<ListingSourcesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  // * computed once per visit; "today" moves on only after a reload
  const [defaultRange] = useState(() => defaultListingSourceRange());
  const [dateRange, setDateRange] = useState<[Dayjs, Dayjs]>(() => [
    dayjs(defaultRange.from),
    dayjs(defaultRange.to),
  ]);

  useEffect(() => {
    if (!idToken) return;
    let cancelled = false;
    setLoading(true);
    authedFetch(idToken, "/api/admin/listing-sources")
      .then(async (response) => {
        if (!response.ok) throw new Error(`listing-sources ${response.status}`);
        return (await response.json()) as ListingSourcesResponse;
      })
      .then((result) => {
        if (!cancelled) setData(result);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [idToken]);

  const range: ListingSourceRange = {
    from: dateRange[0].format(DAY_FORMAT),
    to: dateRange[1].format(DAY_FORMAT),
  };

  const summary = useMemo(
    () =>
      summarizeListingSources(data?.listings ?? [], data?.payments ?? [], {
        from: range.from,
        to: range.to,
      }),
    [data, range.from, range.to],
  );

  return (
    <div className="flex flex-col gap-[16px] p-[16px]">
      <div className="flex flex-wrap items-center justify-between gap-[12px]">
        <h2 className="m-0 text-[20px] font-semibold">刊登來源</h2>
        <DatePicker.RangePicker
          value={dateRange}
          allowClear={false}
          onChange={(value) => {
            if (value?.[0] && value[1]) setDateRange([value[0], value[1]]);
          }}
          disabledDate={(day) =>
            day.isBefore(dayjs(defaultRange.from), "day") ||
            day.isAfter(dayjs(), "day")
          }
        />
      </div>

      {failed && <Alert type="error" message="刊登來源載入失敗，請重新整理" />}

      <Table
        size="small"
        rowKey="key"
        loading={loading}
        pagination={false}
        columns={SUMMARY_COLUMNS}
        dataSource={[...summary.rows, summary.total]}
        rowClassName={(row) =>
          row.key === summary.total.key ? "font-semibold" : ""
        }
        scroll={{ x: 960 }}
      />
      <div className="text-[12px] text-black/45">
        依刊登建立日期統計（{range.from} 至 {range.to}
        ），不含草稿與免付款的刊登。
      </div>
    </div>
  );
}
