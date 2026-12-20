"use client";
import { useEffect, useState } from "react";
import {
  Button as AntButton,
  DatePicker,
  Descriptions,
  Form,
  Input,
  InputNumber,
  Modal,
  Tag,
  message,
} from "antd";
import dayjs from "dayjs";
import type { Dayjs } from "dayjs";
import { useAdminAuth } from "@/hooks";
import { authedFetch } from "@/lib/authedFetch";
import {
  REFUND_ERROR_MESSAGES,
  REFUND_NOTE_MAX_LENGTH,
} from "@/constant/payment";
import type { RefundError } from "@/types";
import type { PaymentOrderRow } from "@/utils/paymentRefund";

const REFUNDS_API = "/api/admin/payments/refunds";

const formatAmount = (amount: number) => `NT$${amount.toLocaleString()}`;

// * the API's error for a refused write, in words
const refundErrorMessage = async (response: Response) => {
  const { error } = (await response.json().catch(() => ({}))) as {
    error?: string;
  };
  if (error && error in REFUND_ERROR_MESSAGES)
    return REFUND_ERROR_MESSAGES[error as RefundError];
  if (response.status === 404) return "找不到這筆付款紀錄，請重新整理";
  return "儲存失敗，請稍後再試";
};

/**
 * The drawer's 付款紀錄 row (issue #144): the listing's paid ECPay orders,
 * and the refund recorded on each. Recording a refund moves no money.
 */
export function PaymentRecords({
  storeId,
  settledPaymentId,
}: {
  storeId: string;
  /** The payment the listing's 刊登費 points to; any other paid one is extra. */
  settledPaymentId?: string;
}) {
  const { idToken } = useAdminAuth();
  const [orders, setOrders] = useState<PaymentOrderRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [version, setVersion] = useState(0);
  const [editing, setEditing] = useState<PaymentOrderRow | null>(null);
  const [saving, setSaving] = useState(false);
  const [messageApi, messageHolder] = message.useMessage();
  const [modal, modalHolder] = Modal.useModal();

  useEffect(() => {
    if (!idToken) return;
    let cancelled = false;
    authedFetch(
      idToken,
      `${REFUNDS_API}?storeId=${encodeURIComponent(storeId)}`,
    )
      .then(async (response) => {
        if (!response.ok) throw new Error(`refunds ${response.status}`);
        return (await response.json()).orders as PaymentOrderRow[];
      })
      .then((result) => {
        if (cancelled) return;
        // * like 刊登來源: a paid payment that didn't settle the listing is a
        // * duplicate too, not only the extra orders on the settled one
        setOrders(
          result.map((order) => ({
            ...order,
            duplicate: order.duplicate || order.paymentId !== settledPaymentId,
          })),
        );
        setFailed(false);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [idToken, storeId, settledPaymentId, version]);

  const handleSave = async (values: RefundFormValues) => {
    if (!idToken || !editing) return;
    setSaving(true);
    try {
      const response = await authedFetch(idToken, REFUNDS_API, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          paymentId: editing.paymentId,
          merchantTradeNo: editing.merchantTradeNo,
          amount: values.amount,
          refundedOn: values.refundedOn.format("YYYY-MM-DD"),
          note: values.note ?? "",
        }),
      });
      if (!response.ok) {
        messageApi.error(await refundErrorMessage(response));
        return;
      }
      messageApi.success(editing.refund ? "已更新退款紀錄" : "已記錄退款");
      setEditing(null);
      setVersion((current) => current + 1);
    } catch {
      messageApi.error("儲存失敗，請稍後再試");
    } finally {
      setSaving(false);
    }
  };

  // * removes the record only; the money stays wherever it is
  const handleDelete = (order: PaymentOrderRow) => {
    modal.confirm({
      title: "刪除這筆退款紀錄？",
      content: "綠界或銀行的退款不會因此改變。",
      okText: "刪除",
      okButtonProps: { danger: true },
      cancelText: "取消",
      onOk: async () => {
        if (!idToken) return;
        try {
          const response = await authedFetch(idToken, REFUNDS_API, {
            method: "DELETE",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              paymentId: order.paymentId,
              merchantTradeNo: order.merchantTradeNo,
            }),
          });
          if (!response.ok) {
            messageApi.error(
              response.status === 404
                ? "這筆退款紀錄已不存在，請重新整理"
                : "刪除失敗，請稍後再試",
            );
            return;
          }
          messageApi.success("已刪除退款紀錄");
        } catch {
          messageApi.error("刪除失敗，請稍後再試");
        } finally {
          setVersion((current) => current + 1);
        }
      },
    });
  };

  const holders = (
    <>
      {messageHolder}
      {modalHolder}
    </>
  );

  if (failed) return <span className="text-black/45">付款紀錄載入失敗</span>;
  if (!orders || orders.length === 0) return holders;

  return (
    <>
      {holders}
      <Descriptions
        column={1}
        size="small"
        labelStyle={{ width: 88 }}
        items={[
          {
            key: "orders",
            label: "付款紀錄",
            children: (
              <div className="flex flex-col gap-[10px]">
                {orders.map((order) => (
                  <OrderLine
                    key={order.merchantTradeNo}
                    order={order}
                    onRecord={() => setEditing(order)}
                    onDelete={() => handleDelete(order)}
                  />
                ))}
              </div>
            ),
          },
        ]}
      />
      <RefundModal
        order={editing}
        saving={saving}
        onCancel={() => setEditing(null)}
        onSave={handleSave}
      />
    </>
  );
}

// * one ECPay order: trade number, amount, 重複付款, and its refund if any
function OrderLine({
  order,
  onRecord,
  onDelete,
}: {
  order: PaymentOrderRow;
  /** 記錄退款, or 修改 when one is recorded */
  onRecord: () => void;
  onDelete: () => void;
}) {
  const { refund } = order;
  return (
    <div className="flex flex-col gap-[2px]">
      <span className="inline-flex flex-wrap items-center gap-x-[8px] gap-y-[4px]">
        <span className="font-mono text-[12px]">{order.merchantTradeNo}</span>
        <span>{formatAmount(order.amount)}</span>
        {order.duplicate && <Tag color="orange">重複付款</Tag>}
      </span>
      {refund && (
        <span className="text-black/65">
          已退款 {formatAmount(refund.amount)} · {refund.refundedOn}
          {refund.note && ` · ${refund.note}`}
        </span>
      )}
      <span className="inline-flex gap-[12px]">
        <AntButton
          size="small"
          type="link"
          className="!px-0"
          onClick={onRecord}
        >
          {refund ? "修改" : "記錄退款"}
        </AntButton>
        {refund && (
          <AntButton
            size="small"
            type="link"
            danger
            className="!px-0"
            onClick={onDelete}
          >
            刪除
          </AntButton>
        )}
      </span>
    </div>
  );
}

interface RefundFormValues {
  amount: number;
  refundedOn: Dayjs;
  note?: string;
}

// * ECPay's yyyy/MM/dd HH:mm:ss → the day it was paid (Taiwan), or null
const paidDay = (paymentDate: string) =>
  paymentDate ? dayjs(paymentDate.slice(0, 10).replaceAll("/", "-")) : null;

// * 記錄退款: amount (default the whole order), day the money went back, note
function RefundModal({
  order,
  saving,
  onCancel,
  onSave,
}: {
  order: PaymentOrderRow | null;
  saving: boolean;
  onCancel: () => void;
  onSave: (values: RefundFormValues) => void;
}) {
  const [form] = Form.useForm<RefundFormValues>();
  const earliest = order ? paidDay(order.paymentDate) : null;

  useEffect(() => {
    if (!order) return;
    form.setFieldsValue({
      amount: order.refund?.amount ?? order.amount,
      refundedOn: order.refund ? dayjs(order.refund.refundedOn) : dayjs(),
      note: order.refund?.note ?? "",
    });
  }, [form, order]);

  return (
    <Modal
      open={order !== null}
      title={order?.refund ? "修改退款紀錄" : "記錄退款"}
      okText="儲存"
      cancelText="取消"
      confirmLoading={saving}
      onOk={() => form.submit()}
      onCancel={onCancel}
      forceRender
    >
      {order && (
        <p className="mb-[16px] text-black/65">
          {order.merchantTradeNo} · {formatAmount(order.amount)}
          {order.duplicate && " · 重複付款"}
          。只記錄退款，不會在綠界退刷，也不會改變刊登狀態。
        </p>
      )}
      <Form form={form} layout="vertical" onFinish={onSave}>
        <Form.Item
          name="amount"
          label="退款金額"
          rules={[{ required: true, message: "請填退款金額" }]}
        >
          <InputNumber
            min={1}
            max={order?.amount}
            precision={0}
            prefix="NT$"
            className="!w-[200px]"
          />
        </Form.Item>
        <Form.Item
          name="refundedOn"
          label="退款日期"
          rules={[{ required: true, message: "請選退款日期" }]}
        >
          <DatePicker
            allowClear={false}
            disabledDate={(day) =>
              day.isAfter(dayjs(), "day") ||
              (earliest !== null && day.isBefore(earliest, "day"))
            }
          />
        </Form.Item>
        <Form.Item name="note" label="備註">
          <Input.TextArea
            maxLength={REFUND_NOTE_MAX_LENGTH}
            showCount
            autoSize={{ minRows: 2, maxRows: 4 }}
            placeholder="例：退件，退加速包 3,000"
          />
        </Form.Item>
      </Form>
    </Modal>
  );
}
