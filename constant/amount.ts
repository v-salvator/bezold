// * budget ranges (萬) for /store-list filters, the buyer club and buyer
// * matching. Plain data, so server code and `node --test` can import it.
export const amountItems: { label: string; key: string; value: number[] }[] = [
  {
    label: "低於 50萬",
    key: "0-50",
    value: [0, 50],
  },
  {
    label: "50 ~ 100萬",
    key: "50-100",
    value: [50, 100],
  },
  {
    label: "100 ~ 150萬",
    key: "100-150",
    value: [100, 150],
  },
  {
    label: "150 ~ 200萬",
    key: "150-200",
    value: [150, 200],
  },
  {
    label: "高於 200萬",
    key: "200-",
    value: [200, Number.POSITIVE_INFINITY],
  },
];
