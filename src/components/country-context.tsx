"use client";

import { createContext, useContext } from "react";

export interface CountryApi {
  country: string | null;
  showHidden: boolean;
  setCountry: (code: string | null) => void;
  setShowHidden: (show: boolean) => void;
}

export const CountryContext = createContext<CountryApi>({
  country: null,
  showHidden: false,
  setCountry: () => undefined,
  setShowHidden: () => undefined,
});

export function useCountry() {
  return useContext(CountryContext);
}
