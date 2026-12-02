// Builds both variants with throwaway settings, then checks the real HTTP gate.
// Needs the ignored photos/masks, like npm run build. No live database or Sheet.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { readdirSync } from "node:fs";
import { createServer } from "node:net";
import { join } from "node:path";

const root = join(import.meta.dirname, "..");
const next = join(root, "node_modules/next/dist/bin/next");
const password = "preview-e2e-passphrase";
const authorization = `Basic ${Buffer.from(`test:${password}`).toString("base64")}`;
const env = {
  ...process.env, NEXT_TELEMETRY_DISABLED: "1", VERCEL_ENV: "production",
  SUPABASE_DATABASE_URL: "", RSVP_SHEET_URL: "", RSVP_SHEET_SECRET: "", RSVP_SHEET_VIEW_URL: "",
  ADMIN_PASSWORD: "preview-admin-password", ADMIN_SESSION_SECRET: "preview-admin-secret-at-least-32-characters",
  TEST_SITE_PASSWORD: password, NEXT_PUBLIC_SITE_URL: "https://test.baskamisko.sk",
};

async function build(variant: string, extra: Record<string, string> = {}) {
  await new Promise<void>((resolve, reject) => {
    let output = "";
    const child = spawn(process.execPath, [next, "build"], { cwd: root, env: { ...env, SITE_VARIANT: variant, TEST_SITE_PASSWORD: "", ADMIN_ONLY: "", ...extra }, stdio: ["ignore", "pipe", "inherit"] });
    child.stdout.on("data", (chunk) => { output += chunk; });
    child.on("error", reject);
    child.on("exit", (code) => code === 0 ? resolve() : reject(new Error(`build ${variant}: ${code}\n${output}`)));
  });
}

async function start(overrides: Record<string, string> = {}) {
  const port = await new Promise<number>((resolve, reject) => {
    const listener = createServer().listen(0, "127.0.0.1", () => {
      const address = listener.address();
      listener.close(() => typeof address === "object" && address ? resolve(address.port) : reject(new Error("no port")));
    });
    listener.on("error", reject);
  });
  // Deliberately contradict the built variant: protection must be baked in.
  const child: ChildProcess = spawn(process.execPath, [next, "start", "-H", "127.0.0.1", "-p", String(port)], {
    cwd: root, env: { ...env, SITE_VARIANT: "public", ...overrides }, stdio: "ignore",
  });
  const base = `http://127.0.0.1:${port}`;
  const stop = async () => {
    if (child.exitCode !== null) return;
    await new Promise<void>((resolve) => { child.once("exit", () => resolve()); child.kill(); });
  };
  for (let attempt = 0; attempt < 120; attempt++) {
    try { await fetch(base); return { base, stop }; } catch { /* starting */ }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  await stop();
  throw new Error("next start did not answer within 30 seconds");
}

test("test deployment protects the invitation, actions, assets and admin on every host", { timeout: 180_000 }, async () => {
  await build("test");
  const server = await start();
  try {
    const staticFile = readdirSync(join(root, ".next/static"), { recursive: true }).find((file) => /\.(js|css)$/.test(String(file)));
    assert.ok(staticFile);
    const asset = `/_next/static/${staticFile}`;
    for (const path of ["/", "/rsvp", "/admin/login", "/admin/export/hostia", "/svadba.ics", "/icon.svg", "/pripravujeme", asset, "/_next/image?url=%2Ficon.svg&w=64&q=75"]) {
      const anonymousHeaders: Record<string, string>[] = [{}, { authorization: "Basic dGVzdDp3cm9uZw==" }, { "next-router-prefetch": "1", RSC: "1" }, { host: "www.baskamisko.sk" }];
      for (const headers of anonymousHeaders) {
        const response = await fetch(server.base + path, { headers, redirect: "manual" });
        assert.equal(response.status, 401, `${path} ${JSON.stringify(headers)}`);
        assert.match(response.headers.get("www-authenticate") || "", /^Basic /);
        assert.match(response.headers.get("cache-control") || "", /no-store/);
      }
    }
    for (const method of ["POST", "HEAD", "OPTIONS"]) {
      const response = await fetch(server.base + "/rsvp", { method, headers: { "Next-Action": "example" }, redirect: "manual" });
      assert.equal(response.status, 401, method);
    }
    const home = await fetch(server.base, { headers: { authorization } });
    assert.equal(home.status, 200);
    assert.match(await home.text(), /href="\/rsvp"/);
    assert.match(home.headers.get("cache-control") || "", /no-store/);
    assert.match(home.headers.get("x-robots-tag") || "", /noindex/);
    const allowedAsset = await fetch(server.base + asset, { headers: { authorization } });
    assert.equal(allowedAsset.status, 200);
    const lockedAgain = await fetch(server.base + asset);
    assert.equal(lockedAgain.status, 401, "authorized assets must not leak to later anonymous requests");
    const admin = await fetch(server.base + "/admin/login", { headers: { authorization } });
    assert.equal(admin.status, 200);
    assert.match(admin.headers.get("content-security-policy") || "", /nonce-/);
    const privateAdmin = await fetch(server.base + "/admin", { headers: { authorization }, redirect: "manual" });
    assert.equal(privateAdmin.status, 307, "the preview password must not grant an admin session");
    assert.equal(new URL(privateAdmin.headers.get("location")!, server.base).pathname, "/admin/login");
  } finally { await server.stop(); }

  const missing = await start({ TEST_SITE_PASSWORD: "" });
  try {
    assert.equal((await fetch(missing.base, { headers: { authorization } })).status, 503);
    assert.equal((await fetch(missing.base + "/icon.svg")).status, 503);
  } finally { await missing.stop(); }
});

test("public production serves the full invitation and RSVP with a separate admin login", { timeout: 180_000 }, async () => {
  await build("public");
  const refreshSecret = "preview-refresh-secret-at-least-32-characters";
  const server = await start({ NEXT_PUBLIC_SITE_URL: "https://www.baskamisko.sk", REVALIDATE_SECRET: refreshSecret });
  try {
    for (const path of ["/", "/rsvp"]) {
      const response = await fetch(server.base + path);
      assert.equal(response.status, 200, path);
      const html = await response.text();
      assert.doesNotMatch(html, /class="soon"/);
      assert.match(html, path === "/" ? /href="\/rsvp"/ : /name="code"/);
      assert.equal(response.headers.has("www-authenticate"), false);
    }
    assert.equal((await fetch(server.base + "/unknown-guest-page")).status, 404);
    const admin = await fetch(server.base + "/admin", { redirect: "manual" });
    assert.equal(admin.status, 307);
    assert.equal(new URL(admin.headers.get("location")!, server.base).pathname, "/admin/login");
    const login = await fetch(server.base + "/admin/login");
    assert.equal(login.status, 200);
    assert.match(await login.text(), /<link rel="manifest" href="\/admin\/manifest.webmanifest"/);
    assert.equal((await fetch(server.base + "/icon.svg")).status, 200);
    assert.doesNotMatch(await (await fetch(server.base)).text(), /rel="manifest"/, "only the admin installs as an app");
    const refresh = (authorization: string) => fetch(server.base + "/api/revalidate", { method: "POST", headers: { authorization } });
    assert.equal((await refresh("Bearer wrong")).status, 401);
    assert.equal((await refresh(refreshSecret)).status, 401, "needs the Bearer scheme");
    assert.equal((await refresh(`Bearer ${refreshSecret}`)).status, 200, "the admin project's request refreshes the guest pages");
  } finally { await server.stop(); }
});

test("admin project serves only the admin and installs as an app", { timeout: 180_000 }, async () => {
  await build("public", { ADMIN_ONLY: "1", NEXT_PUBLIC_SITE_URL: "https://www.baskamisko.sk" });
  // Deliberately unset at runtime: admin-only must be baked into the build.
  const server = await start({ ADMIN_ONLY: "", NEXT_PUBLIC_SITE_URL: "https://www.baskamisko.sk" });
  try {
    const home = await fetch(server.base, { redirect: "manual" });
    assert.equal(home.status, 307);
    assert.equal(new URL(home.headers.get("location")!, server.base).pathname, "/admin");
    for (const path of ["/rsvp", "/svadba.ics", "/pripravujeme", "/opengraph-image.png", "/gowns.svg", "/unknown"]) {
      const response = await fetch(server.base + path, { redirect: "manual" });
      assert.equal(response.status, 404, path);
      assert.match(response.headers.get("x-robots-tag") || "", /noindex/);
    }
    for (const path of ["/rsvp", "/api/revalidate"]) {
      const response = await fetch(server.base + path, { method: "POST", headers: { "Next-Action": "example" }, redirect: "manual" });
      assert.equal(response.status, 404, `POST ${path}`);
    }
    const admin = await fetch(server.base + "/admin", { redirect: "manual" });
    assert.equal(admin.status, 307);
    assert.equal(new URL(admin.headers.get("location")!, server.base).pathname, "/admin/login");
    const login = await fetch(server.base + "/admin/login");
    assert.equal(login.status, 200);
    assert.match(login.headers.get("content-security-policy") || "", /nonce-/);
    const html = await login.text();
    assert.match(html, /<link rel="manifest" href="\/admin\/manifest.webmanifest"/);
    assert.match(html, /<link rel="apple-touch-icon" href="\/admin\/apple-touch-icon.png"/);
    assert.match(html, /<meta name="theme-color" content="#151412"/);
    assert.match(html, /<meta name="apple-mobile-web-app-title" content="B &amp; M"/);
    const manifest = await fetch(server.base + "/admin/manifest.webmanifest");
    assert.equal(manifest.status, 200);
    assert.match(manifest.headers.get("content-type") || "", /application\/manifest\+json/);
    const app = await manifest.json();
    assert.equal(app.start_url, "/admin");
    assert.equal(app.scope, "/admin");
    assert.equal(app.display, "standalone");
    for (const icon of ["/admin/icon-192.png", "/admin/icon-512.png", "/admin/apple-touch-icon.png", "/icon.svg", "/art/black/church.svg"]) {
      const response = await fetch(server.base + icon);
      assert.equal(response.status, 200, icon);
    }
    const staticFile = readdirSync(join(root, ".next/static"), { recursive: true }).find((file) => /\.(js|css)$/.test(String(file)));
    assert.equal((await fetch(`${server.base}/_next/static/${staticFile}`)).status, 200);
  } finally { await server.stop(); }
});
