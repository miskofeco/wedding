// Exercise the release command in a disposable checkout with a simulated CLI.
// No requests reach Vercel and no real deployment settings are read.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, mkdirSync, copyFileSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

function release(args = [], overrides = {}, fixture = {}) {
  const root = mkdtempSync(join(tmpdir(), "wedding-deploy-test-"));
  const originalEnv = 'ORIGINAL="keep-this"\nSUPABASE_DATABASE_URL="postgresql://wedding_public_app@fixture-stale/postgres"\n';
  try {
    mkdirSync(join(root, "scripts"));
    mkdirSync(join(root, ".bin"));
    mkdirSync(join(root, ".vercel"));
    mkdirSync(join(root, "src/lib"), { recursive: true });
    copyFileSync(new URL("../scripts/deploy.mjs", import.meta.url), join(root, "scripts/deploy.mjs"));
    copyFileSync(new URL("../deploy-targets.json", import.meta.url), join(root, "deploy-targets.json"));
    copyFileSync(new URL("../src/lib/supabase-connection.ts", import.meta.url), join(root, "src/lib/supabase-connection.ts"));
    writeFileSync(join(root, ".nvmrc"), process.versions.node.split(".")[0]);
    writeFileSync(join(root, ".gitignore"), ".vercel/\n.bin/\ncalls.jsonl\n");
    writeFileSync(join(root, ".vercel/project.json"), '{"original":true}');
    writeFileSync(join(root, ".vercel/.env.production.local"), originalEnv);
    writeFileSync(join(root, ".bin/npx"), `#!/usr/bin/env node
const fs = require("node:fs");
const args = process.argv.slice(2);
const command = args[2];
const project = args[args.indexOf("--project") + 1];
const target = project.endsWith("-test") ? "test" : project.endsWith("-admin") ? "admin" : "public";
const variant = target === "test" ? "test" : "public";
const pulled = fs.existsSync(".vercel/.env.production.local") ? require("node:util").parseEnv(fs.readFileSync(".vercel/.env.production.local", "utf8")) : {};
fs.appendFileSync("calls.jsonl", JSON.stringify({ command, project, args, variant: process.env.SITE_VARIANT, adminOnly: process.env.ADMIN_ONLY, refresh: process.env.REVALIDATE_SECRET, db: process.env.SUPABASE_DATABASE_URL, password: process.env.TEST_SITE_PASSWORD, fileHasPlaceholder: Object.values(pulled).includes("[SENSITIVE]") }) + "\\n");
if (process.env.FAIL_COMMAND === command && process.env.FAIL_TARGET === target) process.exit(1);
if (command === "pull") {
  fs.writeFileSync(".vercel/project.json", JSON.stringify({projectName: project}));
  const values = { SITE_VARIANT: process.env.BAD_VARIANT === target ? "wrong" : variant,
    NEXT_PUBLIC_SITE_URL: variant === "test" ? "https://test.baskamisko.sk" : "https://www.baskamisko.sk",
    ADMIN_ONLY: target === "admin" ? (process.env.MISSING_ADMIN_ONLY ? "" : "1") : process.env.LEAK_ADMIN_ONLY === target ? "1" : "",
    REVALIDATE_SECRET: process.env.MISSING_REFRESH === target ? "" : "fixture-refresh-secret-of-at-least-32-chars",
    TEST_SITE_PASSWORD: process.env.MISSING_PASSWORD ? "" : process.env.SENSITIVE_PASSWORD ? "[SENSITIVE]" : "test-fixture-password",
    RSVP_CODE: target === "admin" ? "" : process.env.MISSING_CODE === target ? "abc" : "fixture-2027",
    ADMIN_SESSION_SECRET: process.env.SENSITIVE_ADMIN ? "[SENSITIVE]" : process.env.MISSING_SECRET === target ? "" : process.env.SHORT_SECRET === target ? "too-short-fixture-secret" : "fixture-session-secret-of-at-least-32-chars",
    ADMIN_PASSWORD: process.env.SENSITIVE_ADMIN ? "[SENSITIVE]" : process.env.MISSING_ADMIN_PASSWORD === target ? "short" : "fixture-admin-password" };
  const role = process.env.WRONG_DB === target ? (variant === "test" ? "wedding_public_app" : "wedding_test_app") : "wedding_" + variant + "_app";
  if (process.env.MISSING_DB !== target) values.SUPABASE_DATABASE_URL = "postgresql://" + role + "@fixture-" + target + "/postgres";
  if (process.env.SENSITIVE_DB === target) values.SUPABASE_DATABASE_URL = "[SENSITIVE]";
  const previous = process.env.KEEP_LOCAL_VALUES && fs.existsSync(".vercel/.env.production.local") ? require("node:util").parseEnv(fs.readFileSync(".vercel/.env.production.local", "utf8")) : {};
  fs.writeFileSync(".vercel/.env.production.local", Object.entries({...previous, ...values}).map(([k,v]) => k + "=" + JSON.stringify(v)).join("\\n"));
}
`, { mode: 0o755 });
    const git = (...args) => execFileSync("git", args, { cwd: root, stdio: "ignore" });
    git("init", "-b", "main");
    git("add", ".");
    git("-c", "user.name=Test", "-c", "user.email=test@example.invalid", "commit", "-m", "Fixture");
    git("config", "branch.main.remote", ".");
    git("config", "branch.main.merge", "refs/heads/main");
    if (fixture.released) {
      // Every project last received this commit; then the fixture's later commit changes `fixture.change`.
      const head = execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
      writeFileSync(join(root, ".vercel/deployed.json"), JSON.stringify(Object.fromEntries(fixture.released.map((name) => [name, head]))));
      for (const file of fixture.change ?? []) {
        mkdirSync(join(root, file, ".."), { recursive: true });
        writeFileSync(join(root, file), "changed\n");
      }
      if (fixture.change?.length) {
        git("add", ".");
        git("-c", "user.name=Test", "-c", "user.email=test@example.invalid", "commit", "-m", "Change");
      }
    }
    if (overrides.HOLD_LOCK) mkdirSync(join(root, ".vercel/deploy.lock"));
    if (overrides.LOCAL_BUILD_DB) writeFileSync(join(root, ".vercel/build-public.env"), 'SUPABASE_DATABASE_URL="postgresql://wedding_public_app@fixture-build-public/postgres"\n');
    const result = spawnSync(process.execPath, ["scripts/deploy.mjs", ...args], {
      cwd: root, encoding: "utf8",
      env: { ...process.env, PATH: `${join(root, ".bin")}:${process.env.PATH}`, SUPABASE_DATABASE_URL: "postgresql://wedding_public_app@unwanted-local/postgres", ...overrides },
    });
    assert.equal(readFileSync(join(root, ".vercel/project.json"), "utf8"), '{"original":true}');
    assert.equal(readFileSync(join(root, ".vercel/.env.production.local"), "utf8"), originalEnv);
    assert.equal(existsSync(join(root, ".vercel/deploy.lock")), Boolean(overrides.HOLD_LOCK), "release cleans up its own lock and preserves another release's lock");
    const recorded = existsSync(join(root, ".vercel/deployed.json")) ? Object.keys(JSON.parse(readFileSync(join(root, ".vercel/deployed.json"), "utf8"))) : [];
    const calls = existsSync(join(root, "calls.jsonl")) ? readFileSync(join(root, "calls.jsonl"), "utf8").trim().split("\n").map(JSON.parse) : [];
    return { ...result, calls, recorded };
  } finally { rmSync(root, { recursive: true, force: true }); }
}

test("a first release validates all three projects, builds with isolated settings and deploys the same commit", () => {
  const result = release();
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.calls.map((c) => [c.command, c.project]), [
    ["pull", "wedding-site-test"], ["pull", "wedding-site"], ["pull", "wedding-site-admin"],
    ["build", "wedding-site-test"], ["deploy", "wedding-site-test"],
    ["build", "wedding-site"], ["deploy", "wedding-site"],
    ["build", "wedding-site-admin"], ["deploy", "wedding-site-admin"],
  ]);
  const builds = result.calls.filter((c) => c.command === "build");
  assert.deepEqual(builds.map((c) => [c.variant, c.adminOnly, c.db]), [
    ["test", "", "postgresql://wedding_test_app@fixture-test/postgres"],
    ["public", "", "postgresql://wedding_public_app@fixture-public/postgres"],
    ["public", "1", "postgresql://wedding_public_app@fixture-admin/postgres"],
  ]);
  const deploys = result.calls.filter((c) => c.command === "deploy");
  assert.equal(new Set(deploys.map((c) => c.args.find((a) => a.startsWith("commit=")))).size, 1);
  assert.ok(deploys.every((c) => c.args.includes("--prod") && c.args.includes("--prebuilt")));
  assert.deepEqual(result.recorded.sort(), ["admin", "public", "test"]);
  const scope = JSON.parse(readFileSync(new URL("../deploy-targets.json", import.meta.url), "utf8")).scope;
  assert.ok(result.calls.every((c) => c.args[c.args.indexOf("--scope") + 1] === scope), "every CLI call names the team");
});

test("a release skips projects whose output didn't change since their last release", () => {
  const unchanged = release([], {}, { released: ["test", "public", "admin"] });
  assert.equal(unchanged.status, 0, unchanged.stderr);
  assert.deepEqual(unchanged.calls, []);
  const docs = release([], {}, { released: ["test", "public", "admin"], change: ["README.md", "tests/x.test.ts"] });
  assert.equal(docs.status, 0, docs.stderr);
  assert.deepEqual(docs.calls, []);
  const guest = release([], {}, { released: ["test", "public", "admin"], change: ["src/app/(site)/page.tsx"] });
  assert.equal(guest.status, 0, guest.stderr);
  assert.deepEqual([...new Set(guest.calls.map((c) => c.project))], ["wedding-site-test", "wedding-site"]);
  for (const change of [["src/app/admin/page.tsx"], ["src/lib/db.ts"]]) {
    const shared = release([], {}, { released: ["test", "public", "admin"], change });
    assert.deepEqual([...new Set(shared.calls.map((c) => c.project))], ["wedding-site-test", "wedding-site", "wedding-site-admin"], change[0]);
  }
  const missing = release([], {}, { released: ["test", "public"] });
  assert.deepEqual([...new Set(missing.calls.map((c) => c.project))], ["wedding-site-admin"]);
  const forced = release(["--all"], {}, { released: ["test", "public", "admin"] });
  assert.equal(forced.calls.filter((c) => c.command === "deploy").length, 3);
});

test("ADMIN_ONLY is required on the admin project and refused on the others", () => {
  for (const overrides of [{ MISSING_ADMIN_ONLY: "1" }, { LEAK_ADMIN_ONLY: "public" }, { LEAK_ADMIN_ONLY: "test" }, { MISSING_REFRESH: "admin" }, { MISSING_REFRESH: "public" }]) {
    const result = release([], overrides);
    assert.equal(result.status, 1, JSON.stringify(overrides));
    assert.match(result.stderr, /ADMIN_ONLY|REVALIDATE_SECRET/);
    assert.ok(result.calls.every((c) => c.command === "pull"));
  }
  const builds = release().calls.filter((c) => c.command === "build");
  assert.ok(builds.every((c) => c.refresh === "fixture-refresh-secret-of-at-least-32-chars"), "pulled settings reach their own build");
});

test("missing password or wrong public variant stops before either project is built or deployed", () => {
  for (const overrides of [{ MISSING_PASSWORD: "1" }, { BAD_VARIANT: "public" }, { MISSING_CODE: "public" }]) {
    const result = release([], overrides);
    assert.equal(result.status, 1);
    assert.ok(result.calls.every((c) => c.command === "pull"));
  }
});

test("setup check never builds or deploys; a single-target release selects only that project", () => {
  const check = release(["--check"]);
  assert.equal(check.status, 0, check.stderr);
  assert.deepEqual(check.calls.map((c) => c.command), ["pull", "pull", "pull"]);
  const single = release(["--only=public"]);
  assert.equal(single.status, 0, single.stderr);
  assert.ok(single.calls.every((c) => c.project === "wedding-site"));
  const admin = release(["--only=admin"], {}, { released: ["test", "public", "admin"] });
  assert.equal(admin.status, 0, admin.stderr);
  assert.deepEqual(admin.calls.map((c) => [c.command, c.project]), [["pull", "wedding-site-admin"], ["build", "wedding-site-admin"], ["deploy", "wedding-site-admin"]]);
});

test("a failed later release reports the already deployed test site and restores local settings", () => {
  const result = release([], { FAIL_COMMAND: "build", FAIL_TARGET: "public" });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Already deployed: https:\/\/test.baskamisko.sk/);
  assert.equal(result.calls.filter((c) => c.command === "deploy").length, 1);
  assert.deepEqual(result.recorded, ["test"], "only the finished release is recorded, so the next run retries the rest");
});

test("an overlapping release stops before touching project settings or build output", () => {
  const result = release([], { HOLD_LOCK: "1" });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /another deploy\/check/);
  assert.deepEqual(result.calls, []);
});

test("a write-only Vercel password passes the setup check without needing its value locally", () => {
  const result = release(["--check"], { SENSITIVE_PASSWORD: "1" });
  assert.equal(result.status, 0, result.stderr);
  assert.ok(result.calls.every((c) => c.command === "pull"));
});

test("write-only passwords stay out of both local build inputs and are left to Vercel at runtime", () => {
  const result = release([], { SENSITIVE_PASSWORD: "1" });
  assert.equal(result.status, 0, result.stderr);
  for (const build of result.calls.filter((c) => c.command === "build")) {
    assert.equal(build.password, "");
    assert.equal(build.fileHasPlaceholder, false);
  }
});

test("preflight rejects a missing Supabase secret and the other site's database role", () => {
  for (const overrides of [{ KEEP_LOCAL_VALUES: "1", MISSING_DB: "test" }, { WRONG_DB: "test" }]) {
    const result = release([], overrides);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /SUPABASE_DATABASE_URL|wedding_test_app/);
    assert.ok(result.calls.every((c) => c.command === "pull"));
  }
});

test("write-only database settings build source defaults or use target-specific local build values", () => {
  const missing = release([], { SENSITIVE_DB: "public" });
  assert.equal(missing.status, 0, missing.stderr);
  assert.match(missing.stdout, /source content defaults/);
  const publicBuild = missing.calls.find((c) => c.command === "build" && c.project === "wedding-site");
  assert.equal(publicBuild.db, "");
  assert.equal(publicBuild.fileHasPlaceholder, false);
  const configured = release([], { SENSITIVE_DB: "public", LOCAL_BUILD_DB: "1" });
  assert.equal(configured.status, 0, configured.stderr);
  const builds = configured.calls.filter((c) => c.command === "build");
  assert.deepEqual(builds.map((c) => [c.variant, c.db]), [["test", "postgresql://wedding_test_app@fixture-test/postgres"], ["public", "postgresql://wedding_public_app@fixture-build-public/postgres"], ["public", "postgresql://wedding_public_app@fixture-admin/postgres"]]);
});

test("preflight rejects a missing or short admin session secret and a missing admin password", () => {
  for (const overrides of [{ MISSING_SECRET: "public" }, { SHORT_SECRET: "test" }, { MISSING_ADMIN_PASSWORD: "public" }]) {
    const result = release([], overrides);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /ADMIN_SESSION_SECRET|ADMIN_PASSWORD/);
    assert.ok(result.calls.every((c) => c.command === "pull"));
  }
});

test("write-only admin secrets pass the setup check and stay out of local build inputs", () => {
  const result = release([], { SENSITIVE_ADMIN: "1" });
  assert.equal(result.status, 0, result.stderr);
  for (const build of result.calls.filter((c) => c.command === "build")) assert.equal(build.fileHasPlaceholder, false);
});
