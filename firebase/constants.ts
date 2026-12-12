export const COLLECTIONS = {
  STORE:
    process.env.NEXT_PUBLIC_ENV_VERSION === "dev" ? "mockStore" : "prodStore",
  USER: process.env.NEXT_PUBLIC_ENV_VERSION === "dev" ? "mockUser" : "prodUser",
  // * digital-asset inquiries — Admin SDK only (firestore.rules denies clients)
  INQUIRY:
    process.env.NEXT_PUBLIC_ENV_VERSION === "dev"
      ? "mockInquiry"
      : "prodInquiry",
  // * listing follow-up email state, one doc per store — Admin SDK only
  FOLLOW_UP:
    process.env.NEXT_PUBLIC_ENV_VERSION === "dev"
      ? "mockFollowUp"
      : "prodFollowUp",
  // * 頂讓回饋 after a store is marked sold, one doc per store — Admin SDK only
  SOLD_FEEDBACK:
    process.env.NEXT_PUBLIC_ENV_VERSION === "dev"
      ? "mockSoldFeedback"
      : "prodSoldFeedback",
  // * 刊登費 checkouts, one doc per listing payment — Admin SDK only
  PAYMENT:
    process.env.NEXT_PUBLIC_ENV_VERSION === "dev"
      ? "mockPayment"
      : "prodPayment",
  // * verify / reset email send counts, one doc per address and type, so the
  // * public reset endpoint can't be used to flood an inbox — Admin SDK only
  AUTH_EMAIL:
    process.env.NEXT_PUBLIC_ENV_VERSION === "dev"
      ? "mockAuthEmail"
      : "prodAuthEmail",
};
