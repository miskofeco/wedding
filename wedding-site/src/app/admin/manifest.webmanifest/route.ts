// The admin's web app manifest, linked from src/app/admin/layout.tsx only, so the
// admin installs as an app (iPhone: Share → Add to Home Screen) and the invitation
// doesn't. No service worker: guest lists and answers never sit in an offline cache.
// Icons: `npm run icons` (scripts/app-icon.html → public/admin/).
import { site } from "@/content";

export const dynamic = "force-static";

const INK = "#151412"; // --sidebar in src/styles/admin.css

export function GET() {
  const icons = ["any", "maskable"].flatMap((purpose) => [
    { src: "/admin/icon-192.png", sizes: "192x192", type: "image/png", purpose },
    { src: "/admin/icon-512.png", sizes: "512x512", type: "image/png", purpose },
  ]);
  const manifest = {
    id: "/admin",
    name: `${site.couple.mark} · Svadobná administrácia`,
    short_name: site.couple.mark,
    description: "Odpovede hostí, zoznam pozvaných a obsah webu.",
    lang: "sk",
    dir: "ltr",
    // Not "/admin/": the start URL must sit inside the scope, and /admin has no trailing slash.
    start_url: "/admin",
    scope: "/admin",
    display: "standalone",
    orientation: "portrait",
    background_color: INK,
    theme_color: INK,
    icons,
  };
  return new Response(JSON.stringify(manifest), {
    headers: { "Content-Type": "application/manifest+json; charset=utf-8", "Cache-Control": "public, max-age=3600" },
  });
}
