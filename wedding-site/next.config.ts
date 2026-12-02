import type { NextConfig } from "next";
import { comingSoon } from "./src/content/launch";
import { publicCsp } from "./src/lib/csp";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
];

// Drawings and masks keep their names when regenerated, so they can't be cached
// forever: a day fresh, then a week served while the browser checks for a new one.
const assetCache = { key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" };

// Both projects use Vercel's Production environment. The test project explicitly
// opts into the full invitation; the public project keeps the launch switch.
// Unset means public, as in .env.example and src/lib/postgres.ts: the deploy check
// requires an explicit value in both projects, and each database role works only
// in its own schema, so a missing value can't open the test data.
const variant = process.env.SITE_VARIANT || "public";
if (variant !== "public" && variant !== "test") throw new Error("SITE_VARIANT must be public or test.");
// The admin project (admin.baskamisko.sk) builds the same app against the public data
// but serves only /admin (src/proxy.ts). Frozen into the build like the variant.
const adminOnly = process.env.ADMIN_ONLY === "1";
if (adminOnly && variant !== "public") throw new Error("ADMIN_ONLY needs SITE_VARIANT=public: it runs the admin for the public data.");
// The password is validated by the request gate, not while building: Vercel
// Secrets are write-only and unavailable to a local prebuilt deployment.
const showComingSoon = comingSoon && process.env.VERCEL_ENV === "production" && variant !== "test";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Freeze the non-secret variant into the build: removing a runtime variable
  // must never turn a protected test build into a public one. Never put passwords here.
  env: { SITE_VARIANT: variant, ADMIN_ONLY: adminOnly ? "1" : "" },
  experimental: {
    // `next upgrade` offers security-only updates (patch releases for published advisories).
    agentUpgrade: "security",
    // Down from 1 MB, so junk uploads cost less. The largest real bodies are a content
    // save (the action takes up to 100,000 characters of JSON, ~200 kB of Slovak text)
    // and a 300-line invitation paste (~100 kB); tests/authz.e2e.ts sends both.
    serverActions: { bodySizeLimit: "256kb" },
  },
  images: {
    formats: ["image/avif", "image/webp"],
    qualities: [75, 80],
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // /admin gets a stricter, per-request policy from src/proxy.ts.
      {
        source: "/:path((?!admin(?:/|$)).*)",
        headers: [{ key: "Content-Security-Policy", value: publicCsp(process.env.NODE_ENV === "development") }],
      },
      { source: "/art/:path*", headers: [assetCache] },
      { source: "/fills/:path*", headers: [assetCache] },
    ];
  },
  async rewrites() {
    // Before the pages, so it wins over them. Not the page itself, the calendar file it
    // links, /admin, the refresh endpoint the admin project calls, Next.js assets,
    // drawings, masks, the icon or the share image. The admin project never shows it.
    const gate = { source: "/((?!admin(?:/|$)|api/revalidate$|pripravujeme|svadba\\.ics|_next/|art/|fills/|icon\\.svg|opengraph-image).*)", destination: "/pripravujeme" };
    return { beforeFiles: showComingSoon && !adminOnly ? [gate] : [], afterFiles: [], fallback: [] };
  },
};

export default nextConfig;
