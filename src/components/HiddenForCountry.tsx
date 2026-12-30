"use client";

import { hiddenCopy } from "@/lib/eligibility";
import { useCountry } from "./country-context";

export function HiddenForCountry({ hiddenCount }: { hiddenCount: number }) {
  const { country, showHidden, setShowHidden } = useCountry();
  if (!country || hiddenCount === 0) return null;
  return (
    <p className="hidden-inline">
      <span>{hiddenCopy(hiddenCount, country)}</span>
      <button className="text-btn" type="button" onClick={() => setShowHidden(!showHidden)}>
        {showHidden ? "Hide them again" : "Show them"}
      </button>
    </p>
  );
}
