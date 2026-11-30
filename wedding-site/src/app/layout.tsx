import type { Metadata, Viewport } from "next";
import { DM_Sans, Fraunces } from "next/font/google";
import { site } from "@/content";
import { AnchorScroll } from "@/components/AnchorScroll";
import { RevealObserver } from "@/components/RevealObserver";
import { Registration } from "@/components/Registration";
import { bootScript } from "@/lib/boot";
import "@/styles/tokens.css";
import "@/styles/base.css";
import "@/styles/components.css";
import "@/styles/sections.css";
import "@/styles/motion.css";

const fraunces = Fraunces({
  subsets: ["latin", "latin-ext"],
  axes: ["opsz"],
  display: "swap",
  variable: "--font-fraunces",
});

// Italic is used in a few places only (the ampersand, the kickers, the info button), so
// it isn't preloaded and doesn't compete with the hero drawing for bandwidth.
const frauncesItalic = Fraunces({
  subsets: ["latin", "latin-ext"],
  style: "italic",
  axes: ["opsz"],
  display: "swap",
  preload: false,
  variable: "--font-fraunces-italic",
});

const dmSans = DM_Sans({
  subsets: ["latin", "latin-ext"],
  axes: ["opsz"],
  display: "swap",
  variable: "--font-dm-sans",
});

const names = `${site.couple.first} & ${site.couple.second}`;

export const metadata: Metadata = {
  // Chat apps need the share image (app/opengraph-image.png, `npm run og`) as an absolute URL.
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"),
  title: `${names} · ${site.dateLabel}`,
  description: site.description,
  // A private invitation: keep it out of search engines.
  robots: { index: false, follow: false },
  openGraph: {
    title: names,
    description: `${site.dateLabel} · Skrabské · Zlatník`,
    locale: "sk_SK",
    type: "website",
  },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  themeColor: "#ffffff",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="sk" className={`${fraunces.variable} ${frauncesItalic.variable} ${dmSans.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: bootScript }} />
      </head>
      <body>
        <a className="skip" href="#obsah">
          Preskočiť na obsah
        </a>
        {/* Sticker filter: a thin white outline around the black line art, no fill (blur + threshold keeps the edge round, unlike a square morphology kernel). */}
        <svg width="0" height="0" aria-hidden="true" focusable="false" style={{ position: "absolute" }}>
          <filter id="sticker" x="-12%" y="-12%" width="124%" height="124%" colorInterpolationFilters="sRGB">
            <feGaussianBlur in="SourceAlpha" stdDeviation="1.4" result="soft" />
            <feComponentTransfer in="soft" result="wide"><feFuncA type="linear" slope="40" /></feComponentTransfer>
            <feGaussianBlur in="wide" stdDeviation="1.8" result="round" />
            <feComponentTransfer in="round" result="cut"><feFuncA type="linear" slope="12" intercept="-5" /></feComponentTransfer>
            <feFlood floodColor="#ffffff" />
            <feComposite in2="cut" operator="in" result="edge" />
            <feMerge>
              <feMergeNode in="edge" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <filter id="sticker-lg" x="-12%" y="-12%" width="124%" height="124%" colorInterpolationFilters="sRGB">
            <feGaussianBlur in="SourceAlpha" stdDeviation="1.8" result="soft" />
            <feComponentTransfer in="soft" result="wide"><feFuncA type="linear" slope="40" /></feComponentTransfer>
            <feGaussianBlur in="wide" stdDeviation="1.8" result="round" />
            <feComponentTransfer in="round" result="cut"><feFuncA type="linear" slope="12" intercept="-5" /></feComponentTransfer>
            <feFlood floodColor="#ffffff" />
            <feComposite in2="cut" operator="in" result="edge" />
            <feMerge>
              <feMergeNode in="edge" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </svg>
        {children}
        <RevealObserver />
        <Registration />
        <AnchorScroll />
      </body>
    </html>
  );
}
