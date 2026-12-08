import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import NextLink from "next/link";
import LaunchBanner from "@/app/(new)/_components/LaunchBanner";
import SiteNav from "@/app/(new)/_components/SiteNav";
import SiteFooter from "@/app/(new)/_components/SiteFooter";
import {
  addMerchantTradeNo,
  getPaymentById,
} from "@/firebase/serverUtils/payment";
import { getRawStoreById } from "@/firebase/serverUtils/store";
import { getEcpayConfig } from "@/lib/ecpay/config";
import {
  buildCheckoutParams,
  listingItemName,
  listingTradeDesc,
  newMerchantTradeNo,
} from "@/lib/ecpay/aio";
import {
  ACCELERATION_BUNDLE_ITEM_NAME,
  LISTING_PLAN,
  PAYMENT_STATUS,
} from "@/constant/payment";
import { listingFeeBlocker } from "@/utils/payment";
import AutoSubmitForm from "./AutoSubmitForm";
import OpenInBrowser from "./OpenInBrowser";
import styles from "./page.module.css";

export const metadata: Metadata = {
  title: "刊登費付款 — Bezold 頂讓必售",
  robots: { index: false, follow: false },
  // * the URL is the payment link itself — never hand it to another site
  referrer: "no-referrer",
};

// * every visit is a new ECPay order (ECPay refuses a reused trade number)
export const dynamic = "force-dynamic";

const isLineInAppBrowser = (userAgent: string) => /\bLine\//i.test(userAgent);

export default async function PayPage({
  params,
}: {
  params: { paymentId: string };
}) {
  const payment = await getPaymentById(params.paymentId);
  const store = payment ? await getRawStoreById(payment.storeId) : null;
  if (!payment || !store) notFound();

  const config = getEcpayConfig();
  const payUrl = `${config.publicBaseUrl}/pay/${payment.id}`;
  const blocker = listingFeeBlocker(store);

  let content: React.ReactNode;
  if (payment.status === PAYMENT_STATUS.PAID || blocker === "settled") {
    content = (
      <Message mark="done" title="這筆刊登費已經付款">
        <p className={styles.lead}>
          「{store.storeName}
          」的刊登費已完成付款，不需要再付一次。我們審核後就會上架。
        </p>
        <MyListingsLink />
      </Message>
    );
  } else if (payment.status === PAYMENT_STATUS.SUPERSEDED) {
    content = (
      <Message mark="info" title="這筆付款已改用其他方案">
        <p className={styles.lead}>
          你已經為「{store.storeName}
          」選了另一個上架方案，這個付款連結不再使用。請回到我的刊登重新付款。
        </p>
        <MyListingsLink />
      </Message>
    );
  } else if (blocker) {
    content = (
      <Message mark="info" title="這筆刊登目前不需要付款">
        <p className={styles.lead}>
          「{store.storeName}」目前不需要付刊登費。如有疑問，歡迎透過 LINE 客服
          bezoldtw 聯絡我們。
        </p>
        <MyListingsLink />
      </Message>
    );
  } else if (isLineInAppBrowser(headers().get("user-agent") ?? "")) {
    content = (
      <Message mark="info" title="請用瀏覽器開啟付款頁">
        <p className={styles.lead}>
          LINE 內建的瀏覽器無法完成綠界付款。請複製下方連結，貼到 Safari 或
          Chrome 開啟，或點右上角選單選「用預設瀏覽器開啟」。
        </p>
        <OpenInBrowser payUrl={payUrl} />
      </Message>
    );
  } else {
    const merchantTradeNo = newMerchantTradeNo();
    await addMerchantTradeNo(payment.id, merchantTradeNo);
    const fields = buildCheckoutParams(
      {
        merchantTradeNo,
        amount: payment.amount,
        itemName: listingItemName(store.storeName, payment.plan),
        tradeDesc: listingTradeDesc(payment.plan),
        paymentId: payment.id,
        storeId: store.id,
      },
      config,
    );
    content = (
      <Message mark="info" title="正在前往綠界付款頁…">
        <div className={styles.summary}>
          刊登店家：{store.storeName}
          <br />
          {payment.plan === LISTING_PLAN.BUNDLE
            ? `刊登費＋${ACCELERATION_BUNDLE_ITEM_NAME}`
            : "刊登費"}
          ：NT${payment.amount.toLocaleString()}（一次付費）
        </div>
        <AutoSubmitForm
          action={config.checkoutUrl}
          fields={fields}
          paymentId={payment.id}
          merchantTradeNo={merchantTradeNo}
          plan={payment.plan}
        />
        <p className={styles.fine}>
          付款由綠界科技 ECPay 處理，可用信用卡、ATM、超商代碼等方式付款。
        </p>
      </Message>
    );
  }

  return (
    <>
      <LaunchBanner />
      <SiteNav />
      <main className={styles.wrapper}>
        <div className={styles.panel}>{content}</div>
      </main>
      <SiteFooter />
    </>
  );
}

function Message({
  mark,
  title,
  children,
}: {
  mark: "done" | "info";
  title: string;
  children: React.ReactNode;
}) {
  return (
    <>
      <div
        className={mark === "done" ? styles.mark : styles.markGray}
        aria-hidden
      >
        {mark === "done" ? "✓" : "!"}
      </div>
      <h1 className={styles.title}>{title}</h1>
      {children}
    </>
  );
}

const MyListingsLink = () => (
  <div className={styles.actions}>
    <NextLink href="/my-listings" className={styles.primaryLink}>
      到我的刊登管理
    </NextLink>
  </div>
);
