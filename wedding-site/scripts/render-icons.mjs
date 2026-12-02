// `npm run icons`: renders scripts/app-icon.html to the admin's home-screen icons in
// public/admin/ (the manifest in src/app/admin/manifest.webmanifest and the Apple
// touch icon link in src/app/admin/layout.tsx point there). Like the share image they
// are not in git, so run this before deploying if the design changed. Needs Chrome
// (or set CHROME to another Chromium), network access for Google Fonts, and macOS
// `sips` for the smaller sizes.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const template = pathToFileURL(path.join(root, "scripts/app-icon.html")).href;
const outDir = path.join(root, "public/admin");
const sizes = { "icon-512.png": 512, "icon-192.png": 192, "apple-touch-icon.png": 180 };

const chrome = [
  process.env.CHROME,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
].find((p) => p && existsSync(p));
if (!chrome) {
  console.error("Chrome not found. Install it or set CHROME to a Chromium binary.");
  process.exit(1);
}

mkdirSync(outDir, { recursive: true });
const work = mkdtempSync(path.join(tmpdir(), "icon-chrome-"));
const master = path.join(work, "icon-1024.png");
const run = (...args) =>
  execFileSync(
    chrome,
    [
      "--headless=new",
      "--disable-gpu",
      "--hide-scrollbars",
      `--user-data-dir=${path.join(work, "profile")}`,
      "--force-device-scale-factor=1",
      "--window-size=1024,1024",
      "--virtual-time-budget=10000",
      ...args,
      template,
    ],
    { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
  );

try {
  const ready = run("--dump-dom").match(/data-ready="([^"]*)"/)?.[1];
  if (ready !== "ok") {
    console.error(`Not rendered: ${ready || "the page never finished loading"}.`);
    process.exit(1);
  }
  run(`--screenshot=${master}`);
  for (const [file, size] of Object.entries(sizes)) {
    const out = path.join(outDir, file);
    // Downscaled from the large render for clean edges; PNG without alpha, as iOS expects.
    execFileSync("sips", ["-s", "format", "png", "-z", String(size), String(size), master, "--out", out], { stdio: "ignore" });
    console.log(`${path.relative(root, out)}: ${size} px, ${Math.round(statSync(out).size / 1024)} kB`);
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}
