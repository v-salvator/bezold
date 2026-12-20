"use client";
import { useEffect, useMemo, useState } from "react";
import NextLink from "next/link";
import {
  Alert,
  Button as AntButton,
  DatePicker,
  Table,
  Tag,
  type TableProps,
} from "antd";
import dayjs, { type Dayjs } from "dayjs";
import { useAdminAuth } from "@/hooks";
import { authedFetch } from "@/lib/authedFetch";
import type { ListingSourcesResponse } from "@/types";
import { LISTING_PLAN, planAmount } from "@/constant/payment";
import { ACQUISITION_SOURCES } from "@/constant/acquisitionSource";
import {
  type ListingSourceRange,
  type ListingSourceReconcile,
  type PaidListingRow,
  type SourceSummaryRow,
  UNKNOWN_SOURCE,
  defaultListingSourceRange,
  inconsistentListings,
  listingSourcesFileName,
  paidListingRows,
  reconcile,
  summarizeListingSources,
  toListingSourcesCsv,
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

const SOURCE_FILTERS = [
  ...ACQUISITION_SOURCES.map((source) => ({
    text: source.label,
    value: source.value,
  })),
  { text: "未填", value: UNKNOWN_SOURCE },
];

const DETAIL_COLUMNS: TableProps<PaidListingRow>["columns"] = [
  {
    title: header("付款時間"),
    dataIndex: "paidTime",
    key: "paidTime",
    render: (paidTime: string) => (
      <span className="whitespace-nowrap">{paidTime || EMPTY}</span>
    ),
  },
  {
    title: header("店名"),
    key: "storeName",
    render: (_, row) => (
      <NextLink href={`/admin/store/edit/${row.storeId}`}>
        {row.storeName || row.storeId}
      </NextLink>
    ),
  },
  {
    title: header("來源"),
    dataIndex: "sourceLabel",
    key: "source",
    filters: SOURCE_FILTERS,
    onFilter: (value, row) => row.sourceKey === value,
  },
  {
    title: header("方案"),
    dataIndex: "planLabel",
    key: "plan",
    render: (planLabel: string) => (
      <span className="whitespace-nowrap">{planLabel}</span>
    ),
  },
  {
    title: header("金額"),
    key: "amount",
    align: "right",
    render: (_, row) => formatMoney(row.amount),
  },
  {
    title: header("退款"),
    key: "refund",
    align: "right",
    render: (_, row) =>
      row.refund ? (
        <span className="whitespace-nowrap">
          {formatMoney(row.refund.amount)} · {row.refund.refundedOn}
        </span>
      ) : (
        EMPTY
      ),
  },
  {
    title: header("實收"),
    key: "revenue",
    align: "right",
    render: (_, row) => (
      <span className="whitespace-nowrap">
        {row.fullyRefunded && <Tag>已退款</Tag>}
        {formatMoney(row.revenue)}
      </span>
    ),
  },
  {
    title: header("付款方式"),
    dataIndex: "paymentTypeLabel",
    key: "paymentType",
    render: (label: string) => label || EMPTY,
  },
  {
    title: header("綠界交易編號"),
    dataIndex: "tradeNo",
    key: "tradeNo",
    render: (tradeNo: string) => tradeNo || EMPTY,
  },
];

// * the CSV is built here from the rows already on the page
const downloadCsv = (rows: PaidListingRow[]) => {
  const blob = new Blob([toListingSourcesCsv(rows)], {
    type: "text/csv;charset=utf-8",
  });
  const downloadUrl = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = downloadUrl;
  anchor.download = listingSourcesFileName(new Date());
  anchor.click();
  // * revoke on the next tick so the browser has picked the download up
  setTimeout(() => URL.revokeObjectURL(downloadUrl));
};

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

  const { summary, check, inconsistent, details } = useMemo(() => {
    const listings = data?.listings ?? [];
    const payments = data?.payments ?? [];
    const selected = { from: range.from, to: range.to };
    return {
      summary: summarizeListingSources(listings, payments, selected),
      check: reconcile({
        listings,
        payments,
        deletedStoreIds: data?.deletedStoreIds ?? [],
        range: selected,
      }),
      inconsistent: inconsistentListings(listings, payments, selected),
      details: paidListingRows(listings, payments, selected),
    };
  }, [data, range.from, range.to]);

  return (
    <div className="flex flex-col gap-[16px] p-[16px]">
      <div className="flex flex-wrap items-center justify-between gap-[12px]">
        <h2 className="m-0 text-[20px] font-semibold">刊登來源</h2>
        <div className="flex flex-wrap items-center gap-[8px]">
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
          <AntButton
            disabled={!data || details.length === 0}
            onClick={() => downloadCsv(details)}
          >
            匯出 CSV
          </AntButton>
        </div>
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

      {data && <Alert type="info" message={<ReconcileLine check={check} />} />}

      {inconsistent.length > 0 && (
        <Alert
          type="warning"
          message="這些刊登標示已付款，但找不到對應的付款紀錄，未計入統計："
          description={
            <ul className="m-0 pl-[20px]">
              {inconsistent.map((listing) => (
                <li key={listing.id}>
                  <NextLink href={`/admin/store/edit/${listing.id}`}>
                    {listing.storeName || listing.id}
                  </NextLink>
                </li>
              ))}
            </ul>
          }
        />
      )}

      <h3 className="m-0 text-[16px] font-semibold">
        付費刊登明細（{details.length} 筆）
      </h3>
      <Table
        size="small"
        rowKey="storeId"
        loading={loading}
        columns={DETAIL_COLUMNS}
        dataSource={details}
        pagination={{ pageSize: 50, hideOnSinglePage: true }}
        scroll={{ x: 960 }}
      />
    </div>
  );
}

// * 實收 + refunds + duplicates still to refund + deleted listings = what
// * ECPay should list, leaving out the parts that are 0
function ReconcileLine({ check }: { check: ListingSourceReconcile }) {
  const parts = [
    `實收 ${formatMoney(check.revenue)}`,
    check.refunded > 0 && `已退款 ${formatMoney(check.refunded)}`,
    check.pendingDuplicates.amount > 0 &&
      `重複付款待退款 ${formatMoney(check.pendingDuplicates.amount)}（${check.pendingDuplicates.count} 筆）`,
    check.deletedListings.amount > 0 &&
      `已刪除刊登的付款 ${formatMoney(check.deletedListings.amount)}（${check.deletedListings.count} 筆）`,
  ].filter(Boolean);
  return (
    <span>
      {parts.join(" ＋ ")} ＝ {formatMoney(check.gross)}
      ，應等於綠界後台同期間的成功交易金額。
      {check.refunded > 0 &&
        `若綠界的金額已扣除退刷，請比對 ${formatMoney(check.grossLessRefunds)}。`}
      {!check.startsAtFeeStart &&
        "區間不是從 12/1 開始時，綠界依付款日期、本頁依刊登日期統計，金額可能對不上。"}
    </span>
  );
}
