"use client";
import * as React from "react";
import { getTwCities } from "@/utils";

export type DropDownItem<T = undefined> = {
  label: string | React.ReactNode;
  key: string;
  value?: T;
};

export const cityItems = getTwCities().map((cityName) => {
  return {
    label: cityName,
    key: cityName,
  };
});

// * moved to constant/amount.ts so server code can use it; kept here for
// * existing imports
export { amountItems } from "@/constant/amount";
