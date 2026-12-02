// Build and deploy the public site, the password-protected test site and the
// admin (admin.baskamisko.sk) from one pushed commit. Without --only or --all it
// releases only the projects whose output changed since their last release from
// this computer. Setup and per-project environment variables: DEPLOYMENT.md.
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { parseEnv } from "node:util";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { postgresConnectionOptions } from "../src/lib/supabase-connection.ts";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const VERCEL = "vercel@63.1.2";
const sensitivePlaceholder = "[SENSITIVE]";

function stop(message) {
  console.error(`Not deploying: ${message}`);
  process.exit(1);
}

// Release order: test first, public before admin so the refresh endpoint the admin calls exists.
const ALL = ["test", "public", "admin"];
const args = process.argv.slice(2);
const checkOnly = args.includes("--check");
const forceAll = args.includes("--all");
const only = args.find((arg) => arg.startsWith("--only="))?.slice(7);
if (args.some((arg) => !["--check", "--all", ...ALL.map((name) => `--only=${name}`)].includes(arg)) || (only && forceAll)) {
  stop("use --check, --all, --only=public, --only=test or --only=admin.");
}
const config = JSON.parse(readFileSync(path.join(root, "deploy-targets.json"), "utf8"));
// variant: SITE_VARIANT and database schema; siteUrl: the guest pages' address
// (NEXT_PUBLIC_SITE_URL); adminOnly: serves only /admin (ADMIN_ONLY=1).
const targets = Object.fromEntries(ALL.map((name) => {
  const t = config[name];
  if (!t?.project || !t?.url) stop(`deploy-targets.json has no project and url for ${name}.`);
  return [name, { ...t, variant: t.variant ?? name, siteUrl: t.siteUrl ?? t.url, adminOnly: t.adminOnly === true }];
}));
if (!/^team_\w+$/.test(config.scope ?? "")) stop("deploy-targets.json needs the Vercel team id as scope (team_…).");
if (new Set(ALL.map((name) => targets[name].project)).size !== ALL.length) stop("public, test and admin must be different Vercel projects.");
if (targets.admin.variant !== "public" || !targets.admin.adminOnly) stop("the admin target must use the public variant with adminOnly.");

const wanted = readFileSync(path.join(root, ".nvmrc"), "utf8").trim();
if (process.versions.node.split(".")[0] !== wanted) {
  stop(`this is Node ${process.versions.node}; the site is built with Node ${wanted}, as on Vercel (.nvmrc). Run \`nvm use\` first.`);
}

const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
const quiet = (...args) => spawnSync("git", args, { cwd: root, stdio: "ignore" }).status === 0;

// Only this folder counts; ignored photos and notes outside it aren't source changes.
if (!checkOnly) {
  if (!quiet("diff", "--quiet", "HEAD", "--", ".") || git("ls-files", "--others", "--exclude-standard", "--", ".") !== "") {
    stop("wedding-site/ has changes that aren't committed (`git status .`). Commit and push them first.");
  }
  if (!quiet("rev-parse", "--verify", "--quiet", "@{upstream}")) stop("this branch has no upstream. Push it first.");
  if (!quiet("merge-base", "--is-ancestor", "HEAD", "@{upstream}")) stop(`${git("rev-parse", "--abbrev-ref", "HEAD")} has commits that aren't pushed. Push them first.`);
}

const commit = git("rev-parse", "--short", "HEAD");
const head = git("rev-parse", "HEAD");

// The commit each project last received from this computer (ignored .vercel/, written
// after each successful upload). Git can't see photos, masks, icons or Vercel settings:
// after changing those, release with --all or --only.
const recordPath = path.join(root, ".vercel/deployed.json");
const record = existsSync(recordPath) ? JSON.parse(readFileSync(recordPath, "utf8")) : {};
// Files that never reach a build's output.
const irrelevant = (file) => /^(tests|scripts|supabase)\//.test(file) || file.endsWith(".md") || [".env.example", "deploy-targets.json"].includes(file);
// Guest pages and their assets: the admin project doesn't serve them (it does show the drawings in public/art/). Public and test serve
// /admin as well, so admin changes reach every project; anything unknown counts as shared.
const guestOnly = (file) => /^src\/app\/(\(site\)|pripravujeme|svadba\.ics|api)\//.test(file) || /^src\/app\/opengraph-image/.test(file) || file.startsWith("public/fills/") || file === "public/gowns.svg";
function changedSince(name) {
  const last = record[name];
  if (!last || !quiet("cat-file", "-e", `${last}^{commit}`) || !quiet("merge-base", "--is-ancestor", last, "HEAD")) return "never released from here";
  const files = git("diff", "--name-only", "--relative", last, "HEAD", "--", ".").split("\n").filter(Boolean);
  const relevant = files.filter((file) => !irrelevant(file) && !(targets[name].adminOnly && guestOnly(file)));
  return relevant.length ? `${relevant.length} changed file${relevant.length === 1 ? "" : "s"}` : null;
}
let names = only ? [only] : ALL;
if (!checkOnly && !only && !forceAll) {
  names = ALL.filter((name) => {
    const reason = changedSince(name);
    console.log(`${name}: ${reason ? `deploy (${reason})` : "up to date, skipped"}`);
    return reason;
  });
  if (!names.length) {
    console.log("Every project already runs this code. Use --all (or --only=…) after changing photos, icons or Vercel settings.");
    process.exit(0);
  }
}
console.log(`${checkOnly ? "Checking setup for" : "Deploying"} ${commit}: ${git("log", "-1", "--format=%s")}`);

// Both variants share local build output. Overlapping releases could otherwise
// upload a test build to the public project while the other command builds it.
mkdirSync(path.join(root, ".vercel"), { recursive: true });
const lock = path.join(root, ".vercel/deploy.lock");
try { mkdirSync(lock); } catch {
  stop("another deploy/check holds .vercel/deploy.lock. If an interrupted command left it behind, remove that empty folder only after confirming no deploy is running.");
}

function vercel(project, args, { env = process.env } = {}) {
  const result = spawnSync("npx", ["--yes", VERCEL, ...args, "--project", project, "--scope", config.scope, "--non-interactive"], {
    cwd: root, env, stdio: "inherit",
  });
  if (result.error || result.status !== 0) throw new Error(`Vercel ${args[0]} failed for ${project}. See wedding-site/DEPLOYMENT.md for setup.`);
}

// Vercel shares these local files between projects. Restore the original link
// and settings even after a failed build. Each target gets its own pulled copy.
const files = [".vercel/project.json", ".vercel/.env.production.local"];
const snapshot = () => files.map((file) => {
  const full = path.join(root, file);
  return existsSync(full) ? readFileSync(full) : null;
});
const restore = (contents) => files.forEach((file, i) => {
  const full = path.join(root, file);
  if (contents[i] === null) rmSync(full, { force: true });
  else writeFileSync(full, contents[i], { mode: 0o600 });
});
const original = snapshot();
const prepared = [];
const completed = [];
try {
  // Validate every selected project before uploading any. Explicit project and team flags avoid
  // accidentally deploying the full invitation onto the public domain.
  for (const name of names) {
    const target = targets[name];
    console.log(`Checking ${name}: ${target.project} → ${target.url}`);
    const variant = target.variant;
    // The CLI merges in keys from an existing file, even if that file belongs
    // to a different project. Pull into an empty file set; restore originals below.
    rmSync(path.join(root, files[1]), { force: true });
    vercel(target.project, ["pull", "--yes", "--environment=production"]);
    const state = snapshot();
    if (!state[0] || !state[1]) throw new Error(`Missing pulled settings for ${target.project}.`);
    const settings = JSON.parse(state[0].toString());
    if (settings.projectName && settings.projectName !== target.project) throw new Error(`Project mismatch for ${target.project}.`);
    const env = parseEnv(state[1].toString());
    if (env.SITE_VARIANT !== variant) throw new Error(`Set SITE_VARIANT=${variant} in ${target.project} → Settings → Environment Variables → Production.`);
    if (env.NEXT_PUBLIC_SITE_URL !== target.siteUrl) throw new Error(`Set NEXT_PUBLIC_SITE_URL=${target.siteUrl} in ${target.project} (Production).`);
    // Both directions: on the public project ADMIN_ONLY would turn the invitation into the admin login.
    if (target.adminOnly && env.ADMIN_ONLY !== "1") throw new Error(`Set ADMIN_ONLY=1 in ${target.project} (Production).`);
    if (!target.adminOnly && env.ADMIN_ONLY) throw new Error(`Remove ADMIN_ONLY from ${target.project}: it would replace the invitation with the admin.`);
    // The admin project signs its refresh request with it and public checks it (src/lib/guest-refresh.ts).
    if ((target.adminOnly || name === "public") && env.REVALIDATE_SECRET !== sensitivePlaceholder && (env.REVALIDATE_SECRET || "").length < 32) {
      throw new Error(`Set REVALIDATE_SECRET (the same value of at least 32 characters in wedding-site and wedding-site-admin) in ${target.project} (Production).`);
    }
    // Without the invitation code the RSVP form refuses every answer (src/lib/rsvp-code.ts, same rule).
    // The admin project serves no RSVP form.
    if (!target.adminOnly && env.RSVP_CODE !== sensitivePlaceholder && (env.RSVP_CODE || "").normalize("NFD").replace(/[\u0300-\u036f\s-]/g, "").length < 6) {
      throw new Error(`Set RSVP_CODE (the code printed on the invitation, at least 6 letters or digits) in ${target.project} (Production).`);
    }
    if (name === "test") {
      if (env.TEST_SITE_PASSWORD === sensitivePlaceholder) {
        console.log("TEST_SITE_PASSWORD is configured as a Vercel Secret. Its value stays on Vercel; the deployed site enforces the 16-character minimum.");
      } else if ((env.TEST_SITE_PASSWORD || "").length < 16) {
        throw new Error("Set TEST_SITE_PASSWORD (at least 16 characters) in wedding-site-test (Production).");
      }
    }
    // Without the session secret the RSVP prompt lets nobody in (src/lib/rsvp-access.ts) and admin login
    // is off; without the password admin login is off (src/lib/auth.ts, same minimums).
    // A write-only Secret arrives as the placeholder; the deployed site enforces its minimum.
    if (env.ADMIN_SESSION_SECRET !== sensitivePlaceholder && (env.ADMIN_SESSION_SECRET || "").length < 32) {
      throw new Error(`Set ADMIN_SESSION_SECRET (at least 32 characters, e.g. \`openssl rand -base64 48\`) in ${target.project} (Production).`);
    }
    if (env.ADMIN_PASSWORD !== sensitivePlaceholder && (env.ADMIN_PASSWORD || "").length < 12) {
      throw new Error(`Set ADMIN_PASSWORD (at least 12 characters) in ${target.project} (Production).`);
    }
    if (!env.SUPABASE_DATABASE_URL) throw new Error(`Set SUPABASE_DATABASE_URL in ${target.project} (Production).`);
    if (env.SUPABASE_DATABASE_URL === sensitivePlaceholder) {
      // When supplied, this local copy includes admin edits in the initial static build.
      const localBuildPath = path.join(root, `.vercel/build-${name}.env`);
      const buildSecrets = existsSync(localBuildPath) ? parseEnv(readFileSync(localBuildPath, "utf8")) : {};
      const dbUrl = buildSecrets.SUPABASE_DATABASE_URL;
      env.SUPABASE_DATABASE_URL = dbUrl && dbUrl !== sensitivePlaceholder ? dbUrl : "";
      if (!env.SUPABASE_DATABASE_URL) console.log(`${target.project} will build with source content defaults. Vercel supplies the database secret at runtime.`);
    }
    if (env.SUPABASE_DATABASE_URL) {
      try {
        postgresConnectionOptions(env.SUPABASE_DATABASE_URL, `wedding_${variant}`, false);
      } catch {
        throw new Error(`Use the wedding_${variant}_app Supabase connection in ${target.project} and its local build settings.`);
      }
    }
    prepared.push({ name, target, state, env });
  }
  if (checkOnly) console.log(`Settings are ready for ${names.join(", ")}. Nothing was deployed.`);
  else {
    for (const { name, target, state, env } of prepared) {
      console.log(`Building and deploying ${name}: ${target.url}`);
      restore(state);
      // Runtime-only Secrets are injected by Vercel when it runs the deployment.
      // They aren't required to build pages and placeholders must never be used
      // as credentials locally. Rewrite the file too: vercel build reads it again.
      const localEnv = Object.fromEntries(Object.entries(env).map(([key, value]) => [key, value === sensitivePlaceholder ? "" : value]));
      writeFileSync(path.join(root, files[1]), Object.entries(localEnv).map(([key, value]) => `${key}=${JSON.stringify(value)}`).join("\n"), { mode: 0o600 });
      // Empty optional values stop .env.local from leaking settings into either build.
      const buildEnv = {
        ...process.env,
        SUPABASE_DATABASE_URL: "", RSVP_CODE: "",
        ADMIN_PASSWORD: "", ADMIN_SESSION_SECRET: "", TEST_SITE_PASSWORD: "",
        ADMIN_ONLY: "", REVALIDATE_SECRET: "",
        ...localEnv,
        VERCEL_ENV: "production",
      };
      vercel(target.project, ["build", "--prod"], { env: buildEnv });
      vercel(target.project, ["deploy", "--prebuilt", "--prod", "--yes", "--meta", `commit=${commit}`, "--meta", `siteVariant=${name}`]);
      completed.push(target.url);
      record[name] = head;
      writeFileSync(recordPath, `${JSON.stringify(record, null, 2)}\n`);
    }
    console.log(`Deployed ${commit}: ${completed.join(" and ")}`);
  }
} catch (error) {
  console.error(error.message);
  if (completed.length) console.error(`Already deployed: ${completed.join(", ")}. The projects are separate releases; \`npm run deploy\` again releases only the ones still behind.`);
  process.exitCode = 1;
} finally {
  try { restore(original); } finally { rmSync(lock, { recursive: true, force: true }); }
}
