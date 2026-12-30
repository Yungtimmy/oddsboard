import type { Metadata } from "next";
import { Space_Grotesk } from "next/font/google";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import { AppShell } from "@/components/AppShell";
import { loadBoard } from "@/lib/board";
import "./globals.css";

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-space",
});

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000"),
  title: {
    default: "Oddsboard",
    template: "%s · Oddsboard",
  },
    description: "Know what you can enter, and what it really pays. Country eligibility, cash prizes, and quotes from the source.",

  icons: {
    icon: "/favicon.svg",
  },
  openGraph: {
    title: "Oddsboard",
    description: "Know what you can enter, and what it really pays. Country eligibility, cash prizes, and quotes from the source.",

    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Oddsboard",
    description: "Know what you can enter, and what it really pays. Country eligibility, cash prizes, and quotes from the source.",

  },
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const now = new Date();
  const snapshot = await loadBoard(now);
  return (
    <html lang="en" className={`${spaceGrotesk.variable} ${GeistSans.variable} ${GeistMono.variable}`}>
      <body className={GeistSans.className}>
        <AppShell listings={snapshot.listings} nowIso={now.toISOString()}>
          {children}
        </AppShell>
      </body>
    </html>
  );
}
