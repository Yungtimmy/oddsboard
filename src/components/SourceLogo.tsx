import { initials, logoLabel, logoSrc } from "@/lib/display";
import type { Listing } from "@/lib/types";

export function SourceLogo({
  listing,
  size = "",
}: {
  listing: Listing;
  size?: "" | "sm" | "lg";
}) {
  const src = logoSrc(listing);
  const cls = ["logo", size, src ? "" : "av"].filter(Boolean).join(" ");
  if (src) {
    return (
      <span className={cls}>
        {/* Source marks are small local files from the approved design pack. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt="" />
      </span>
    );
  }
  return (
    <span className={cls} aria-hidden="true">
      {initials(logoLabel(listing))}
    </span>
  );
}
