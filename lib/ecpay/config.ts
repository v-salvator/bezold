// * ECPay settings from server-only env vars. Dev runs on ECPay stage with
// * the public test merchant; prod values exist only on Vercel.
export interface EcpayConfig {
  merchantId: string;
  hashKey: string;
  hashIv: string;
  checkoutUrl: string;
  queryUrl: string;
  // * where ECPay and phones reach us: the ngrok URL in dev, the site in prod
  publicBaseUrl: string;
}

const required = (name: string) => {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is not set`);
  return value;
};

export const getEcpayConfig = (): EcpayConfig => {
  const paymentHost =
    process.env.ECPAY_STAGE === "false"
      ? "https://payment.ecpay.com.tw"
      : "https://payment-stage.ecpay.com.tw";
  const publicBaseUrl =
    process.env.ECPAY_CALLBACK_BASE_URL?.trim() ||
    required("NEXT_PUBLIC_APP_URL");

  return {
    merchantId: required("ECPAY_MERCHANT_ID"),
    hashKey: required("ECPAY_HASH_KEY"),
    hashIv: required("ECPAY_HASH_IV"),
    checkoutUrl: `${paymentHost}/Cashier/AioCheckOut/V5`,
    queryUrl: `${paymentHost}/Cashier/QueryTradeInfo/V5`,
    publicBaseUrl: publicBaseUrl.replace(/\/$/, ""),
  };
};
