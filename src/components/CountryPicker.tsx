"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { COUNTRIES, countryName, isCountryCode } from "@/lib/countries";
import { ChevronIcon } from "./icons";
import { useCountry } from "./country-context";

const QUICK = ["NG", "US", "GB", "IN", "KE"];

export function CountryPicker({ prominent = false }: { prominent?: boolean }) {
  const { country, setCountry } = useCountry();
  if (!prominent) {
    return (
      <label className="country">
        <span>Can I enter?</span>
        <span className="sel country-select">
          <select
            aria-label="Your country"
            value={country ?? ""}
            onChange={(event) => {
              const value = event.target.value;
              setCountry(value && isCountryCode(value) ? value : null);
            }}
          >
            <option value="">Any country</option>
            {COUNTRIES.map((item) => (
              <option key={item.code} value={item.code}>
                {item.name}
              </option>
            ))}
          </select>
          <ChevronIcon />
        </span>
      </label>
    );
  }
  return <HeroCountryPicker />;
}

function HeroCountryPicker() {
  const { country, setCountry } = useCountry();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const root = useRef<HTMLDivElement | null>(null);
  const button = useRef<HTMLButtonElement | null>(null);
  const [menuBox, setMenuBox] = useState<{ top: number; left: number; width: number } | null>(null);
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return COUNTRIES;
    return COUNTRIES.filter((item) => item.name.toLowerCase().includes(q) || item.code.toLowerCase() === q);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const place = () => {
      const box = button.current?.getBoundingClientRect();
      if (!box) return;
      setMenuBox({ top: box.bottom + 6, left: box.left, width: box.width });
    };
    place();
    const onPointer = (event: MouseEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    window.addEventListener("mousedown", onPointer);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("mousedown", onPointer);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open]);

  return (
    <div className="country-hero" ref={root}>
      <span>Your country</span>
      <button
        ref={button}
        className="country-search"
        type="button"
        aria-expanded={open}
        aria-haspopup="listbox"
        onClick={() => {
          setOpen((value) => {
            const next = !value;
            if (next) {
              const box = button.current?.getBoundingClientRect();
              if (box) setMenuBox({ top: box.bottom + 6, left: box.left, width: box.width });
            }
            return next;
          });
        }}
      >
        <span>{country ? countryName(country) : "Any country"}</span>
        <ChevronIcon />
      </button>
      {open && menuBox ? (
        <div
          className="country-menu"
          style={{ top: menuBox.top, left: menuBox.left, width: menuBox.width }}
        >
          <input
            type="search"
            value={query}
            placeholder="Search countries"
            aria-label="Search countries"
            autoFocus
            onChange={(event) => setQuery(event.target.value)}
          />
          <ul role="listbox">
            <li>
              <button
                type="button"
                onClick={() => {
                  setCountry(null);
                  setOpen(false);
                  setQuery("");
                }}
              >
                Any country
              </button>
            </li>
            {matches.map((item) => (
              <li key={item.code}>
                <button
                  type="button"
                  aria-current={country === item.code ? "true" : undefined}
                  onClick={() => {
                    setCountry(item.code);
                    setOpen(false);
                    setQuery("");
                  }}
                >
                  {item.name}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <div className="country-quick">
        {QUICK.map((code) => (
          <button
            key={code}
            className="chip"
            type="button"
            aria-pressed={country === code}
            onClick={() => setCountry(country === code ? null : code)}
          >
            {countryName(code)}
          </button>
        ))}
      </div>
    </div>
  );
}
