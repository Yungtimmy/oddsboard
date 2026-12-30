import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

export const alt = "Oddsboard: know what you can enter and what it really pays";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function OpenGraphImage() {
  const font = await readFile(join(process.cwd(), "node_modules/geist/dist/fonts/geist-sans/Geist-SemiBold.ttf"));
  const mark = await readFile(join(process.cwd(), "public/logo/concept-3-mark-dark.svg"));
  const markSrc = `data:image/svg+xml;base64,${mark.toString("base64")}`;
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "#0c0e12",
          color: "#f1f2ee",
          padding: "64px 72px",
          fontFamily: "Geist",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <img src={markSrc} width={64} height={64} alt="" />
          <div style={{ fontSize: 36, fontWeight: 700, letterSpacing: -1 }}>Oddsboard</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div style={{ fontSize: 68, lineHeight: 1.05, letterSpacing: -2, fontWeight: 700, maxWidth: 900 }}>
            Know what you can enter. And what it really pays.
          </div>
          <div style={{ fontSize: 28, color: "#a7adb8", maxWidth: 860 }}>
            Country eligibility, cash prizes, and quotes from the source.
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 12, color: "#c6f24e", fontSize: 22 }}>
          <div style={{ width: 12, height: 12, borderRadius: 99, background: "#c6f24e" }} />
          oddsboards.vercel.app
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [{ name: "Geist", data: font, weight: 600, style: "normal" }],
    },
  );
}
