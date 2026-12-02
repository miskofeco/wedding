import { test, afterEach } from "node:test";
import assert from "node:assert/strict";

const { refreshAuthorized, refreshGuestSite } = await import("../src/lib/guest-refresh.ts");
const { POST } = await import("../src/app/api/revalidate/route.ts");

const secret = "a-refresh-secret-of-at-least-32-characters";
const saved = { ...process.env };
const realFetch = globalThis.fetch;
afterEach(() => {
  process.env = { ...saved };
  globalThis.fetch = realFetch;
});

test("the refresh endpoint accepts only the shared secret", async () => {
  delete process.env.REVALIDATE_SECRET;
  assert.equal(refreshAuthorized(`Bearer ${secret}`), false, "unset secret refuses everyone");
  process.env.REVALIDATE_SECRET = "too-short";
  assert.equal(refreshAuthorized("Bearer too-short"), false, "a short secret counts as unset");
  process.env.REVALIDATE_SECRET = secret;
  assert.equal(refreshAuthorized(`Bearer ${secret}`), true);
  assert.equal(refreshAuthorized(secret), false, "needs the Bearer scheme");
  assert.equal(refreshAuthorized(`Bearer ${secret}x`), false);
  assert.equal(refreshAuthorized(null), false);

  const call = (authorization?: string) =>
    POST(new Request("https://www.baskamisko.sk/api/revalidate", { method: "POST", headers: authorization ? { authorization } : {} }));
  assert.equal((await call()).status, 401);
  assert.equal((await call("Bearer wrong")).status, 401);
  const ok = await call(`Bearer ${secret}`);
  assert.equal(ok.status, 200);
  assert.match(ok.headers.get("cache-control") || "", /no-store/);
});

test("only the admin project asks the public site to refresh", async () => {
  const calls: { url: string; init: RequestInit }[] = [];
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response("{}", { status: 200 });
  }) as typeof fetch;
  process.env.REVALIDATE_SECRET = secret;
  process.env.NEXT_PUBLIC_SITE_URL = "https://www.baskamisko.sk/";

  delete process.env.ADMIN_ONLY;
  assert.equal(await refreshGuestSite(), true);
  assert.equal(calls.length, 0, "same deployment: revalidatePath is enough");

  process.env.ADMIN_ONLY = "1";
  assert.equal(await refreshGuestSite(), true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://www.baskamisko.sk/api/revalidate");
  assert.equal(calls[0].init.method, "POST");
  assert.equal(new Headers(calls[0].init.headers).get("authorization"), `Bearer ${secret}`);
});

test("a failed refresh is reported, not thrown", async () => {
  process.env.ADMIN_ONLY = "1";
  process.env.NEXT_PUBLIC_SITE_URL = "https://www.baskamisko.sk";
  process.env.REVALIDATE_SECRET = secret;
  const quiet = console.error;
  console.error = () => {};
  try {
    globalThis.fetch = (async () => new Response("", { status: 401 })) as typeof fetch;
    assert.equal(await refreshGuestSite(), false);
    globalThis.fetch = (async () => { throw new Error("offline"); }) as typeof fetch;
    assert.equal(await refreshGuestSite(), false);
    delete process.env.REVALIDATE_SECRET;
    assert.equal(await refreshGuestSite(), false, "missing secret");
    process.env.REVALIDATE_SECRET = secret;
    process.env.NEXT_PUBLIC_SITE_URL = "http://www.baskamisko.sk";
    assert.equal(await refreshGuestSite(), false, "never sends the secret without TLS");
  } finally {
    console.error = quiet;
  }
});
