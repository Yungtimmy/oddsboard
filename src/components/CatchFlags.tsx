import type { CatchFlag, Listing } from "@/lib/types";

function isStandardAgeLimit(flag: CatchFlag): boolean {
  return flag.kind === "age_limit" && (flag.label === "Age limit" || /\b18\b/.test(flag.label));
}

export function CatchFlags({ listing, row = false, all = false }: { listing: Listing; row?: boolean; all?: boolean }) {
  const catches = all ? listing.catches : listing.catches.filter((item) => !isStandardAgeLimit(item));
  void row;
  if (!catches.length && listing.noCostToEnter !== true) return null;
  return (
    <span className="catches">
      {listing.noCostToEnter === true ? <span className="catch free">No cost to enter</span> : null}
      {catches.map((item) => (
        <span key={item.kind} className="catch">
          {item.label}
        </span>
      ))}
    </span>
  );
}
