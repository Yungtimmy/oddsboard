"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { isCountryCode } from "@/lib/countries";
import { canEnter } from "@/lib/eligibility";
import type { Listing } from "@/lib/types";
import { CountryPicker } from "./CountryPicker";
import { CountryContext } from "./country-context";
import { DetailDrawer } from "./DetailDrawer";
import { DrawerContext } from "./drawer-context";

const COUNTRY_KEY = "oddsboard.country";

const TABS = [
  { href: "/", label: "Overview", match: (path: string) => path === "/" },
  { href: "/hackathons", label: "Hackathons", match: (path: string) => path.startsWith("/hackathons") },
  { href: "/bounties", label: "Bounties", match: (path: string) => path.startsWith("/bounties") },
  { href: "/ambassadors", label: "Ambassadors", match: (path: string) => path.startsWith("/ambassadors") },
] as const;

export function AppShell({
  listings,
  nowIso,
  children,
}: {
  listings: Listing[];
  nowIso: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [openId, setOpenId] = useState<string | null>(null);
  const [country, setCountryState] = useState<string | null>(null);
  const [showHidden, setShowHidden] = useState(false);
  const visibleListings = useMemo(
    () => listings.filter((item) => canEnter(item, country)),
    [listings, country],
  );
  const counts = useMemo(
    () => ({
      hackathons: visibleListings.filter((item) => item.category === "hackathon").length,
      bounties: visibleListings.filter((item) => item.category === "bounty").length,
      ambassadors: visibleListings.filter((item) => item.category === "ambassador").length,
    }),
    [visibleListings],
  );
  const selected = listings.find((item) => item.id === openId) ?? null;

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const drawer = params.get("drawer");
    if (drawer && listings.some((item) => item.id === drawer)) setOpenId(drawer);
    const fromUrl = params.get("country");
    const stored = window.localStorage.getItem(COUNTRY_KEY);
    const next = fromUrl && isCountryCode(fromUrl) ? fromUrl.toUpperCase() : stored && isCountryCode(stored) ? stored.toUpperCase() : null;
    setCountryState(next);
    if (next) window.localStorage.setItem(COUNTRY_KEY, next);
  }, [listings]);

  function setCountry(code: string | null) {
    setCountryState(code);
    setShowHidden(false);
    if (code) window.localStorage.setItem(COUNTRY_KEY, code);
    else window.localStorage.removeItem(COUNTRY_KEY);
    const url = new URL(window.location.href);
    if (code) url.searchParams.set("country", code);
    else url.searchParams.delete("country");
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
  }

  useEffect(() => {
    document.body.classList.toggle("drawer-open", Boolean(openId));
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenId(null);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.classList.remove("drawer-open");
    };
  }, [openId]);

  const api = useMemo(
    () => ({
      openId,
      open: (id: string) => setOpenId(id),
      close: () => setOpenId(null),
    }),
    [openId],
  );

  const countryApi = { country, showHidden, setCountry, setShowHidden };
  const withCountry = (href: string) => (country ? `${href}?country=${country}` : href);

  return (
    <CountryContext.Provider value={countryApi}>
    <DrawerContext.Provider value={api}>
      <header className="top">
        <div className="top-in">
          <Link className="brand" href={withCountry("/")}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="mark" src="/logo/concept-3-mark-dark.svg" alt="" width={28} height={28} />
            Oddsboard
          </Link>
          {pathname === "/" ? null : <CountryPicker />}
          <nav className="nav" aria-label="Sections">
            <Link href={withCountry("/")} aria-current={pathname === "/" ? "page" : undefined}>
              Overview
            </Link>
            <Link href={withCountry("/hackathons")} aria-current={pathname.startsWith("/hackathons") ? "page" : undefined}>
              Hackathons <span className="c">{counts.hackathons}</span>
            </Link>
            <Link href={withCountry("/bounties")} aria-current={pathname.startsWith("/bounties") ? "page" : undefined}>
              Bounties <span className="c">{counts.bounties}</span>
            </Link>
            <Link href={withCountry("/ambassadors")} aria-current={pathname.startsWith("/ambassadors") ? "page" : undefined}>
              Ambassadors <span className="c">{counts.ambassadors}</span>
            </Link>
          </nav>
        </div>
      </header>
      <main>{children}</main>
      <footer>
        <span>Confirm who can enter, the cash prize, and requirements quoted from the source page</span>
        <span className="fc">Powered by Firecrawl</span>
      </footer>
      <nav className="tabbar" aria-label="Sections">
        {TABS.map((tab) => (
          <Link key={tab.href} href={withCountry(tab.href)} aria-current={tab.match(pathname) ? "page" : undefined}>
            <TabIcon href={tab.href} />
            {tab.label}
          </Link>
        ))}
      </nav>
      <DetailDrawer listing={selected} listings={listings} nowIso={nowIso} onClose={() => setOpenId(null)} />
    </DrawerContext.Provider>
    </CountryContext.Provider>
  );
}

function TabIcon({ href }: { href: string }) {
  if (href === "/") {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="3" y="3" width="7" height="7" rx="2" />
        <rect x="14" y="3" width="7" height="7" rx="2" />
        <rect x="3" y="14" width="7" height="7" rx="2" />
        <rect x="14" y="14" width="7" height="7" rx="2" />
      </svg>
    );
  }
  if (href === "/hackathons") {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 6h16M4 12h16M4 18h10" />
        <circle cx="19" cy="18" r="1.6" />
      </svg>
    );
  }
  if (href === "/bounties") {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
        <circle cx="12" cy="12" r="5" />
        <circle cx="12" cy="12" r="1.2" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20a6.5 6.5 0 0 1 13 0" />
      <path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14.5a6.5 6.5 0 0 1 3.5 5.5" />
    </svg>
  );
}
