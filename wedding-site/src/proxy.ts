import { NextResponse, type NextRequest } from "next/server";
import { bootScript } from "@/lib/boot";
import { adminCsp } from "@/lib/csp";
import { testSiteAuthorized } from "@/lib/test-site-auth";

// /admin shows text guests typed, so it gets a strict policy: only scripts
// carrying this request's nonce (Next.js adds it to its own) and the boot
// script, by hash. Guest pages get the baseline policy from next.config.ts.
// The test project's password gate runs before every page, action and asset,
// including on its generated vercel.app URLs. It never trusts the Host header.
let bootHash: Promise<string> | null = null;
const hashBoot = async () => {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(bootScript));
  return `sha256-${btoa(String.fromCharCode(...new Uint8Array(digest)))}`;
};

// Every test-site response, the refusals included: never cached, never indexed.
const TEST_HEADERS = { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow, noarchive" };
const privateResponse = (response: NextResponse) => {
  for (const [key, value] of Object.entries(TEST_HEADERS)) response.headers.set(key, value);
  return response;
};

// The admin project (ADMIN_ONLY, admin.baskamisko.sk) serves the admin and the files
// its pages load, nothing of the invitation: / opens the admin, everything else is 404.
// The manifest and home-screen icons live under /admin too (public/admin/); the
// programme editor shows the drawings from /art/.
const adminOnlyAllowed = (path: string) =>
  path === "/admin" || path.startsWith("/admin/") || path.startsWith("/_next/") || path.startsWith("/art/") || path === "/icon.svg";

export async function proxy(request: NextRequest) {
  const testSite = process.env.SITE_VARIANT === "test";
  const adminOnly = process.env.ADMIN_ONLY === "1";
  const finish = (response: NextResponse) => {
    if (adminOnly) response.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
    return testSite ? privateResponse(response) : response;
  };
  if (adminOnly) {
    const path = request.nextUrl.pathname;
    if (path === "/") return finish(NextResponse.redirect(new URL("/admin", request.url)));
    if (!adminOnlyAllowed(path)) return finish(new NextResponse("Nenájdené.", { status: 404, headers: { "Cache-Control": "no-store" } }));
  }
  // `next dev` skips the gate so local work against the test schema needs no login.
  // Every build, local or on Vercel, runs with NODE_ENV=production and keeps it.
  if (testSite && process.env.NODE_ENV !== "development") {
    const password = process.env.TEST_SITE_PASSWORD || "";
    if (password.length < 16) return finish(new NextResponse("Heslo testovacej stránky nie je nastavené.", { status: 503 }));
    if (!testSiteAuthorized(request.headers.get("authorization"), password)) {
      // Header values must be Latin-1, and browsers decode the realm inconsistently,
      // so the realm stays plain ASCII; the page text below carries the diacritics.
      return finish(new NextResponse("Ak chcete pokračovať, zadajte heslo testovacej stránky.", {
        status: 401,
        headers: { "WWW-Authenticate": 'Basic realm="Svadba - test", charset="UTF-8"' },
      }));
    }
  }

  const isAdmin = request.nextUrl.pathname === "/admin" || request.nextUrl.pathname.startsWith("/admin/");
  if (!isAdmin) return finish(NextResponse.next());

  const nonce = btoa(crypto.randomUUID());
  const policy = adminCsp(nonce, await (bootHash ??= hashBoot()), process.env.NODE_ENV === "development");

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("Content-Security-Policy", policy);
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", policy);
  return finish(response);
}

// Every path, not only /admin: the test site's password gate must cover it all.
// On the public site that is one cheap pass-through per request.
export const config = {
  matcher: "/:path*",
};
