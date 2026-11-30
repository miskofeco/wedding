# Code review: wedding site (security, performance, code quality)

Reviewed on 2026-10-25 against `main` at `9df55d6` (working tree had one unstaged edit to `.gitignore`). Read-only: nothing in the repository, production, or the real Google Sheet was changed. Dynamic checks ran against a scratch copy of `wedding-site/` on localhost with a scratch database and throwaway admin credentials; the production build was served locally for header checks. Paths below are relative to `wedding-site/` unless stated otherwise.

## 1. Executive summary

The site is in good shape for a launch with real guests. Authentication, session handling, SQL access, CSP, exports and the guest form are all built carefully and the code matches what the README claims: every admin action and the CSV route re-check the session (confirmed by calling all 13 server actions and every admin route without a cookie), all SQL is parameterised, the cookie is HttpOnly/Secure/SameSite=strict and scoped to `/admin`, cross-site action calls are rejected, formula-like guest text is neutralised in both CSV and the Sheet, and no secret reaches the client bundles or the git history.

**Correction:** SEC-005, first rated Low, is a High-severity leak of guest data from the admin pages (see SEC-005); it is fixed on `main` and must be deployed. Apart from that there are no release blockers. The weakest point is brute-force resistance of the single shared admin password: the only durable limit the README relies on, the Vercel Firewall rule on `POST ^/(rsvp|admin/login)$`, does not apply to server actions, which run on any path (confirmed: the login action executed when posted to `/`), and the in-process limiter forgets on every new serverless instance. The second real gap is data retention: when no Google Sheet is connected, "deleting" an answer or invitation only soft-deletes it and the personal data stays in the database forever. Performance is strong for a static invitation (TTFB and CLS are not an issue, images are optimised), with the proxy running on every guest request and 366 KB of preloaded fonts as the two things worth trimming.

**Three fixes with the highest value**

1. Make the login limit durable and path-independent (SEC-001): rate-limit all POSTs (or requests carrying a `Next-Action` header) in the Firewall, and back the per-IP login counter with a small table in Turso. Effort S–M.
2. Hard-delete answers and invitations when no Sheet is configured, so deletion never depends on the mirror (SEC-002). Effort S.
3. Add `server-only` guards to the secret-reading modules and an integration test that asserts every admin action and route redirects without a cookie (MNT-001, MNT-002). Effort S.

## 2. Automated results

Run with Node 25.6.1 (the project pins 24.x in `.nvmrc`; see MNT-003).

| Check | Result | Key numbers |
| --- | --- | --- |
| `npm run lint` | pass | 0 errors, 0 warnings; 2 inline disables in the code |
| `npm run typecheck` | pass | `strict: true`, no `any`, 7 non-null assertions (all safe) |
| `npm test` | pass | 30/30 in 250 ms (rsvp, session, limit, records, ics, Code.gs) |
| `npm run build` | pass | 13 static pages; `/` static, `/rsvp` ISR 1 h, `/svadba.ics` static, `/pripravujeme` static, all `/admin/*` dynamic, proxy present |
| `npm audit --omit=dev` | pass | 0 vulnerabilities |
| `npm audit` (incl. dev) | pass | 0 vulnerabilities |

Build output measured from `.next/`:

| Page | Scripts | JS raw | JS gzip | HTML |
| --- | --- | --- | --- | --- |
| `/` | 12 | 616 KB | 194 KB | 117 KB (65 KB inline RSC payload, 12.5 KB inline SVG) |
| `/rsvp` | 12 | 624 KB | 197 KB | 30 KB |
| `/pripravujeme` | 12 | 607 KB | 191 KB | 25 KB |

All client JS: 773 KB raw / 231 KB gzip across 23 chunks; the three largest chunks (React DOM, Next runtime, shared) are 73 + 36 + 39 KB gzip. CSS: guest pages load one 47 KB / 11 KB gzip file. Fonts: 6 preloaded woff2 files, 366 KB in total (Fraunces normal + italic, DM Sans; latin + latin-ext each). Drawings: 34 SVGs tracked in git, 1.2 MB total (largest 108 KB). Photos: 3 JPEG sources, 2.7 MB, served by `next/image` as AVIF/WebP.

Local lab timings (production build, unthrottled, embedded browser; see PERF-006 for what could not be measured): TTFB 10–16 ms, DOMContentLoaded 38–106 ms, load 45–277 ms, CLS 0, no long tasks, 520 DOM nodes, 37 images of which 34 lazy, page height 11,438 px at 375 px wide.

## 3. Attack-surface map

| Entry point | Kind | Auth | Inputs | Data touched |
| --- | --- | --- | --- | --- |
| `/`, `/pripravujeme` | static page | none | none | content table at build time |
| `/rsvp` | ISR page (1 h) | none | none | content (deadline, contact) |
| `/svadba.ics` | static route handler | none | none | content (ceremony time, places) |
| `submitRsvp` (`src/app/(site)/rsvp/actions.ts`) | server action, runs on any path | none; honeypot, per-instance 10/10 min per IP | name, attending, guests, party[], kid-N, dietary, message, submission UUID, hp_note | INSERT `answers`; Sheet upsert after reply |
| `/admin/login` | dynamic page | none | none | env presence |
| `login` (`src/app/admin/actions.ts:36`) | server action, any path | none; 600 ms delay, 8/IP + 30 global per 15 min per instance | password | sets `bm_admin` cookie |
| `logout` | server action | cookie | none | clears cookie |
| `/admin`, `/admin/odpovede`, `/admin/pozvani`, `/admin/zoznam`, `/admin/obsah/[part]` | dynamic pages | cookie, checked in `admin/(app)/layout.tsx:16` | `?id`, `?nova`, `?stav`, `[part]` (whitelisted) | SELECT answers, invites, content |
| `saveAnswer`, `removeAnswer`, `assignInvite` | server actions | `requireAdmin()` | RSVP fields + `id`, `invite` (36-char hex/dash) | UPDATE/INSERT/soft-DELETE `answers` |
| `saveInvite`, `addInvitesInBulk`, `removeInvite`, `toggleReminded` | server actions | `requireAdmin()` | household, members, expected, side, group, contact, note, `lines` (≤300) | `invites`, cascades `answers.invite_id` |
| `saveSiteContent`, `resetSiteContent` | server actions | `requireAdmin()` | `key` (4 values), `value` JSON ≤ 100 kB, validated per part | `content` table; revalidates `/` |
| `syncSheet` | server action | `requireAdmin()` | none | reads pending rows, POSTs to Apps Script |
| `/admin/export/[kind]` | route handler | `isAdmin()` → 401 | `kind` (4 values, else 404) | full answers + invites as CSV, `no-store` |
| `src/proxy.ts` | proxy (middleware) | n/a | path | sets nonce CSP on `/admin/*`; rewrites guest pages while `comingSoon` |
| Apps Script `doPost` (`google-sheet/Code.gs:64`) | public HTTPS endpoint, runs as the owner | shared secret in body, constant-time compare | `action`, `table`, `row`, `id` | the Sheet; optional e-mail per new answer |
| Apps Script `doGet` | public | none | none | returns `use_post` |

Security headers were confirmed on every route served locally (`/`, `/rsvp`, `/svadba.ics`, `/admin*`, 404, static chunks, drawings): HSTS 2 years with subdomains, `X-Frame-Options: DENY`, `frame-ancestors 'none'`, nosniff, `Referrer-Policy: strict-origin-when-cross-origin`, Permissions-Policy, no `X-Powered-By`. Guest routes carry the baseline CSP; `/admin*` carries the per-request nonce CSP with `'strict-dynamic'` and the boot-script hash.

## 4. Scorecard

| Area | Score | Reasoning |
| --- | --- | --- |
| Security | 4 / 5 | Auth, session, injection, CSRF and XSS are handled well and verified; loses a point because the only durable brute-force limit is bypassable and the memory limiter is per instance. |
| Privacy | 3 / 5 | Minimal data, no logging of answers, exports `no-store`, HTTPS enforced to the Sheet; but deletion depends on the Sheet integration and retention is manual. |
| Performance | 4 / 5 | Static guest pages, ISR for the deadline, optimised photos, cleaned-up listeners; the proxy on every request and 366 KB of fonts are the avoidable costs. |
| Maintainability | 4 / 5 | Small, well-named modules, typed content, consistent result types, honest comments; secrets are protected by convention only and some rules are duplicated across three files. |
| Test coverage | 3 / 5 | Pure helpers are tested well; nothing covers authorization, the DB layer, the export route, the mirror failure path or the admin content validators. |

## 5. Findings

Severity: Critical / High / Medium / Low / Info. Confidence: Confirmed (reproduced), Likely (clear from code), Speculative (worth checking).

### A. Security

#### SEC-001 · High · Confirmed · Brute-force limit on the admin password is per instance, and the Firewall rule the README relies on does not cover server actions

- **Location:** `src/lib/auth.ts:72-76`, `src/lib/limit.ts:1-3`, `src/app/admin/actions.ts:40-51`, `README.md:62,107`.
- **Evidence:** The limiter is a `Map` in module scope ("every server instance counts on its own and forgets on restart"). The README's compensating control is a Vercel Firewall rule on `POST` to `^/(rsvp|admin/login)$`. Server actions are dispatched by the `Next-Action` header, not by the path. Posting the `login` action to `/` and to `/pripravujeme` ran the password check (`{"error":"Nesprávne heslo."}` both times); posting `submitRsvp` to `/` stored an answer (`{"status":"sent"}`). The in-process limiter itself works: attempts 1–6 took ~620 ms each, then "Príliš veľa pokusov" at once; it also resets whenever a new instance starts, and on a host that is not Vercel it is bypassed by a spoofed `x-forwarded-for` (confirmed locally; on Vercel the header is platform-set).
- **Impact:** A scripted guesser spreads attempts across paths and instances; the only remaining brake is the 600 ms delay per attempt per instance. With a 12-character passphrase this is not an immediate compromise, but it is weaker than the README describes. OWASP A07:2021 Identification and Authentication Failures; CWE-307.
- **Proposed fix:**
  1. Change the Firewall rule to `POST` on any path (guests only POST to the RSVP form, so the volume is tiny), or condition it on the presence of the `next-action` request header. Update `README.md:107`.
  2. Add a durable counter in Turso for the login only: a `login_attempts(key TEXT PRIMARY KEY, count INTEGER, since TEXT)` table written in `login()` before `passwordMatches`, keyed by a SHA-256 of the IP (no raw IPs stored), with the same 8/15 min window. One extra query per login attempt is fine.
  3. Keep the 600 ms delay and raise `MIN_PASSWORD` to 16, or recommend a 4-word passphrase in `.env.example`.
- **Effort:** S (rule) + M (table).
- **Test to add:** a test for the DB-backed limiter using the file client (`blocked after 8 hits, clears after window`), and an integration test that posts the login action id to `/` and expects the limiter to answer, not the password check.

#### SEC-002 · Medium · Likely · Deleting an answer or invitation never removes it from the database unless a Google Sheet is configured and reachable

- **Location:** `src/lib/answers.ts:117-125` (soft delete), `src/lib/answers.ts:128-139` (hard delete only inside `mirrorAnswer`, which returns `false` at once when `!sheetConfigured()`), same pattern in `src/lib/invites.ts:95-121`.
- **Evidence:** `deleteAnswer` sets `deleted_at` and `sheet_pending = 1`. The row is removed only by `mirrorAnswer` after `sheetDelete` succeeds. With `RSVP_SHEET_URL` unset, `mirrorAnswer` exits before touching the row; `syncPending` counts it as `left` forever. The admin sidebar then shows "Tabuľka Google nie je pripojená" and hides the pending count, so nobody notices.
- **Impact:** Guest names, dietary (health) and contact data the couple believe they deleted stay in Turso indefinitely; the privacy note on `/rsvp` promises deletion. GDPR Art. 5(1)(e) storage limitation; CWE-459 Incomplete Cleanup.
- **Proposed fix:** In `mirrorAnswer`/`mirrorInvite`, when `!sheetConfigured()` treat the mirror as satisfied: hard-delete soft-deleted rows and set `sheet_pending = 0` on the rest. Alternatively, `deleteAnswer` hard-deletes immediately when the Sheet is not configured. Also show the pending count in `SyncButton` even when the Sheet is off.
- **Effort:** S.
- **Test to add:** with the file client and no `RSVP_SHEET_URL`: `createAnswer` → `deleteAnswer` → `syncPending` → `SELECT COUNT(*) FROM answers` is 0.

#### SEC-003 · Low · Confirmed · The global login counter lets anyone lock the couple out

- **Location:** `src/lib/auth.ts:75` (`all: createLimiter(30, WINDOW_MS)`), `src/app/admin/actions.ts:41`.
- **Evidence:** 30 wrong passwords from any address block every login on that instance for 15 minutes; the same message is returned to the couple.
- **Impact:** Cheap denial of service against the admin on the day the couple most want to check answers. Mitigated by instance churn. CWE-645.
- **Proposed fix:** Drop the global counter once SEC-001's durable per-IP limit exists, or raise it to a few hundred and log a warning instead of blocking.
- **Effort:** S. **Test:** limiter test asserting a second key is not blocked by the first key's hits (exists for per-key; add one for the removed global).

#### SEC-004 · Low · Likely · Sessions cannot be revoked individually and do not rotate

- **Location:** `src/lib/session.ts:10-24`, `src/lib/auth.ts:52-54`.
- **Evidence:** The token is `admin.<expires>.<password fingerprint>.<hmac>`: stateless, no issued-at, no random id. `endSession` only deletes the cookie; a copied cookie stays valid for up to 7 days or until `ADMIN_PASSWORD`/`ADMIN_SESSION_SECRET` change (which the README documents as the response to a lost device). The HMAC construction and comparison are correct (`timingSafeEqual` with a length check), and the password fingerprint tying tokens to the current password is a good touch.
- **Impact:** A stolen cookie survives logout. Acceptable for a two-person admin that knows to rotate the secret; noted so the choice is explicit.
- **Proposed fix:** Optional: add `iat` to the payload and an `ADMIN_SESSIONS_NOT_BEFORE` env value (or a one-row DB setting) that `verifyToken` checks, so "sign everyone out" needs no redeploy of secrets. Effort S. **Test:** token issued before the cut-off fails.

#### SEC-005 · High · Confirmed (corrected after the review) · Admin pages send their content, guest data included, to visitors without a cookie

- **Location:** `src/app/admin/(app)/layout.tsx:16` (`requireAdmin()`), while `src/app/admin/(app)/page.tsx`, `odpovede/page.tsx`, `pozvani/page.tsx`, `zoznam/page.tsx`, `obsah/[part]/page.tsx` and `src/app/admin/data.ts:21` had no check.
- **Evidence:** The original review checked only the status codes and the first bytes of each response and saw a 307 to `/admin/login`, so it rated this Low. That was wrong. Next renders the pages next to the layout, so the redirect response's body still carried the rendered page. With one fake answer in a local database, a request to `/admin`, `/admin/odpovede` and `/admin/pozvani` without a cookie returned 307 with the guest's name and dietary note in the body (dev server; a production build of the same code returned 307 with 16–20 kB of page content). Browsers follow the redirect and don't show the body; a script reads it.
- **Impact:** Names, dietary (health) notes, contacts and messages of every guest were readable by anyone who requests an admin URL. Production very likely had this until the fix is deployed. OWASP A01:2021 Broken Access Control; CWE-862 Missing Authorization; GDPR Art. 32.
- **Fix (merged in Phase 1):** `await requireAdmin()` at the top of `loadBoard()` in `src/app/admin/data.ts` and in `ContentPage`. `npm run test:authz` now asserts that no page content reaches responses without a cookie. Verified locally: the same requests return no page content or guest data on all six admin pages.
- **Still open:** deploy the fix. Whether the leak was exploited can't be told from the code; Vercel's request logs for `/admin*` without a session would show unusual traffic.

#### SEC-006 · Info · Confirmed · Oversized action bodies end in an unhandled error

- **Location:** server action body limit (Next default 1 MB).
- **Evidence:** A 1.2 MB RSVP message produced a 500 with `Body exceeded 1 MB limit`; a 200 kB message was handled normally (`Najviac 1000 znakov.`).
- **Proposed fix:** `experimental.serverActions.bodySizeLimit: "64kb"` in `next.config.ts` (the largest legitimate payload, 300 bulk-invite lines, is well under that) to cut the cost of junk uploads. Effort S.

#### SEC-007 · Info · Likely · `ADMIN_SESSION_SECRET` quality is checked by length only

- **Location:** `src/lib/auth.ts:16-19`; `README.md` local example `any-random-string-of-at-least-32-characters`.
- **Evidence:** The README's placeholder passes the ≥ 32 check if copied literally; `.env.example` correctly gives the `openssl rand -base64 48` command instead.
- **Proposed fix:** Refuse a small set of placeholder values and require at least 16 distinct characters, or replace the README example with the command. Effort S.

#### SEC-008 · Info · Confirmed · Prefetch responses under `/admin` carry no CSP

- **Location:** `src/proxy.ts:39-43` (`missing` prefetch headers), `next.config.ts:26-29` excludes `/admin`.
- **Evidence:** `GET /admin/odpovede` with `next-router-prefetch: 1` answered 307 with the other security headers but no `Content-Security-Policy`. Such responses are RSC payloads or redirects, never HTML, so nothing executes.
- **Proposed fix:** None required; if you want uniformity, drop the `missing` clause (the cost is one nonce per prefetch).

#### SEC-009 · Info · Likely · Duplicate-key lookup ignores deleted answers

- **Location:** `src/lib/answers.ts:79-82`.
- **Evidence:** `SELECT id FROM answers WHERE submission = ?` has no `deleted_at IS NULL`; a guest retrying after the couple deleted their answer is told "sent" while nothing is stored. The unique partial index also means a race between two identical retries surfaces as "failed" once.
- **Proposed fix:** Add `AND deleted_at IS NULL` and treat a `UNIQUE` violation as success by re-selecting. Effort S.

#### SEC-010 · Info · Confirmed · Apps Script endpoint

- **Location:** `google-sheet/Code.gs:64-85,164-169,247-255`.
- **Evidence:** Secret compared with a constant-time loop (length leaks, which is harmless), checked before the script lock is taken, input re-validated and length-limited, every column forced to plain text and formula starters prefixed, errors collapsed to `bad_request`, `doGet` refuses. The web app must run as the owner with "Anyone" access; the secret is the only guard and is sent in the HTTPS body, never in a URL. Solid. One note: `list` returns the whole tab to any holder of the secret, so rotate `RSVP_SECRET` together with `RSVP_SHEET_SECRET` if either leaks (not written down in `SETUP.md`).

#### SEC-011 · Info · Confirmed · Supply chain and secrets

- `package.json` pins exact versions; lockfile v3; `npx --yes vercel@63.1.2` is pinned; `npm audit` clean for prod and dev.
- Install hooks present: `sharp` (image optimizer) and `unrs-resolver` (ESLint import resolver) run native-binary installs; `libsql` native is only loaded for the local file DB; the production bundle uses the HTTP client (`src/lib/db.ts:73-81`). Acceptable; review them when bumping.
- No `ADMIN_*`, `RSVP_SHEET_*`, `TURSO_*` strings in `.next/static`; `NEXT_PUBLIC_SITE_URL` is used server-side only. `git log -p` contains only the README's placeholder values; `.env.local` and `.vercel/` have never been committed. The pending `.gitignore` edit adds `.env*` at the repository root, which would also hide a re-added `wedding-site/.env.example`; add `!.env.example` next to it.
- CI (`.github/workflows/ci.yml`) uses `permissions: contents: read` and pins actions by major tag (`@v5`), not by SHA. Low.

#### Solid, in one line each

- Password comparison: SHA-256 of both sides then `timingSafeEqual` (`auth.ts:30-36`). Correct.
- Cookie flags: `HttpOnly`, `Secure` in production, `SameSite=Strict`, `Path=/admin`, 7 days (`auth.ts:43-49`). Correct.
- CSRF: Next rejects a foreign `Origin` on actions (confirmed: `Invalid Server Action request` with `Origin: https://evil.example`); the login form is a server action.
- SQL: every statement uses `?` parameters; the only interpolation is `PRAGMA user_version = ${i + 1}` with an integer loop index (`db.ts:88`).
- XSS: no `dangerouslySetInnerHTML` except the hashed boot script; guest text with `<img onerror>`/`<script>` rendered as text in `/admin/odpovede` (0 `img`/`script` elements in the table, no console errors); admin-edited content reaches guests only as text, drawings are picked from a whitelist, the playlist link must start with `https://`.
- CSV: `toCsv` prefixes `= + - @ \t \r` with `'` and quotes `"` `;` and newlines; confirmed in the four exports with `=HYPERLINK`, `@SUM`, `+1`, `-2+3` and a multi-line cell. `kind` is a `switch` with a 404 default; the filename is built from whitelisted values only.
- ICS: `escapeText` and 75-octet folding are tested; everything in the file comes from content files, validated times, or `NEXT_PUBLIC_SITE_URL`; CRLF cannot enter (multiline cleaner normalises `\r`).
- Input validation: every field cleaned (NFC, control characters stripped), length-capped, enum-checked; confirmed for 99 guests, 101-character names, 1001-character messages, a missing third name, NUL bytes, non-UUID keys, 20 names with `guests=10` (extras ignored).
- Honeypot: a filled `hp_note` answers "sent" and stores nothing (confirmed; the DB count did not change).
- SSRF: the Apps Script URL comes from the environment only and must be `https://` in production (`sheet.ts:12-18`); the timeout is 15 s with `AbortSignal.timeout`.
- Fail-safe configuration: a missing or short `ADMIN_PASSWORD`/`ADMIN_SESSION_SECRET` disables login with a clear notice; a missing `TURSO_DATABASE_URL` in production disables storage and the form says the answer was not received.
- Logging: the local server log from all tests contained none of the submitted names or messages; errors log messages only.
- `error.tsx`/`global-error.tsx` show no details; `robots: noindex`.

### B. Performance

#### PERF-001 · Medium · Likely · The proxy runs on every guest request even when the coming-soon gate is off

- **Location:** `src/proxy.ts:47` (matcher `/((?!admin(?:/|$)|pripravujeme|svadba\.ics|_next/|art/|fills/|icon\.svg).*)`), `src/proxy.ts:22-24`.
- **Evidence:** The build reports `ƒ Proxy (Middleware)`; the guest matcher is unconditional, so `/`, `/rsvp` and every 404 go through the function and return `NextResponse.next()` once `comingSoon` is `false`. On Vercel the proxy runs before the static cache is served, so each page view costs a function invocation and its latency.
- **Impact:** Avoidable per-request latency and invocation count on the free plan for pages that are otherwise served straight from the CDN.
- **Proposed fix:** Move the gate out of the proxy: in `next.config.ts` add `async rewrites() { return comingSoon && process.env.VERCEL_ENV === "production" ? [{ source: "/((?!admin|pripravujeme|svadba\\.ics|_next|art|fills|icon\\.svg).*)", destination: "/pripravujeme" }] : []; }` (evaluated at build time), and reduce the proxy matcher to `/admin/:path*`. The prebuilt deploy already runs `vercel pull` so `VERCEL_ENV` is set during the local build.
- **Effort:** S. **Test:** `middleware-manifest.json` lists only the `/admin` matcher; `GET /` on the production build has no proxy headers; with `comingSoon = true` the rewrite still serves the coming-soon page (one build each).

#### PERF-002 · Low · Confirmed · 366 KB of fonts are preloaded on every page

- **Location:** `src/app/layout.tsx:13-26` (Fraunces normal + italic with the `opsz` axis, DM Sans; subsets `latin` + `latin-ext`).
- **Evidence:** Six `<link rel="preload" as="font">` tags (70, 80, 66, 31, 61, 58 KB). Italic is used in four places (`.amp`, two kickers, the river label). The browser console warned on `/admin` that all six preloads went unused.
- **Impact:** On a slow mobile connection the fonts compete with the hero drawing (the LCP image) for bandwidth; `display: swap` prevents invisible text, so the cost is bandwidth and a possible font swap flash, not a block.
- **Proposed fix:** Keep both subsets (Slovak needs `latin-ext`). Options in order of effect: load the italic face with `preload: false` (a second `Fraunces({ style: ["italic"], preload: false })` object mapped to a `--font-fraunces-italic` variable used only by those four rules); drop `axes: ["opsz"]` if the optical-size look is not essential (files shrink noticeably); or self-host subset files for the Slovak alphabet.
- **Effort:** S. **Test:** none; check the preload count in `.next/server/app/index.html` after the change.

#### PERF-003 · Low · Confirmed · Client JS is 194 KB gzip on a mostly static page; the home HTML is 117 KB

- **Location:** build output; `src/app/(site)/page.tsx`; `src/components/sections/Journey.tsx` (inline SVG map).
- **Evidence:** Twelve scripts on `/` (616 KB raw / 194 KB gzip); the app's own client components are small, the rest is React 19 + the Next runtime, which every route shares and the browser caches with `immutable`. The HTML carries the whole tree twice (markup and the 65 KB inline RSC payload), including the map.
- **Impact:** Roughly 200 KB gzip before hydration on first visit; subsequent navigations are cheap. Not a regression risk, a floor.
- **Proposed fix:** Nothing structural. Keep `"use client"` boundaries as small as they are (they are: `Nav`, `Countdown`, `MapCar`, `RouteTimeline`, `PaletteStory`, `RsvpForm`, observers). If you want to shave the HTML, render the map `<defs>`/road paths from a tiny data array in a client component instead of inline SVG strings.
- **Effort:** n/a.

#### PERF-004 · Low · Speculative · Content saves may not purge `/svadba.ics` and `/rsvp`

- **Location:** `src/app/admin/actions.ts:177` (`revalidatePath("/", "layout")`), `src/app/svadba.ics/route.ts:5` (`force-static`), `src/app/(site)/rsvp/page.tsx:20` (`revalidate = 3600`).
- **Evidence:** `/` and `/svadba.ics` are served with `s-maxage=31536000`. Layout-level revalidation should cover both, but this was not verified on a Vercel deployment and route handlers are a known edge case.
- **Proposed fix:** Add explicit `revalidatePath("/svadba.ics")` and `revalidatePath("/rsvp")` after a save; cheap insurance. **Effort:** S. **Test:** on a preview deploy, save a ceremony time and fetch `/svadba.ics` (expect the new `DTSTART`).

#### PERF-005 · Info · Likely · Database and mirror

- Cold start runs one batch of four `CREATE … IF NOT EXISTS` statements (`db.ts:83`): one extra round trip per new instance to Turso in Dublin; fine. Admin pages make three queries per request (answers, invites, content), unpaginated `SELECT *` on tables that will hold at most a few hundred rows; fine. `loadBoard` and `readContent` are wrapped in `react.cache`, so a page and its layout share one read.
- The Sheet mirror runs in `after()` (`rsvp/actions.ts:40`, `admin/actions.ts:33`): the RSVP reply took 10–20 ms locally while the mirror ran afterwards, and with the mock sheet down the 15 s timeout did not delay the reply. Correct design.
- Region: README says to pin the function region to the database's region; this could not be verified from the repository.

#### PERF-006 · Info · Partly measured · Core Web Vitals

- Lighthouse is not installed on this machine and the embedded browser pane does not report paint timings, so LCP, FCP and INP were not measured. Measured: TTFB 10–16 ms local, DOMContentLoaded 38–106 ms, CLS 0 (fonts `swap` with explicit sizes on every `next/image`, no layout shifts recorded), no long tasks, 520 DOM nodes.
- LCP element by construction: the hero drawing `couple-cool.svg`, loaded eagerly with `fetchPriority="high"` and a preload link (`Drawing.tsx:24-25`, confirmed in the HTML). The two other above-the-fold drawings are eager with normal priority. Good.
- Run Lighthouse on production once after the coming-soon page is switched off; the `?static` switch makes screenshots repeatable.

#### Solid, in one line each

- Rendering strategy is right: `/` and `/pripravujeme` static, `/rsvp` ISR 1 h for the deadline (the action re-checks it anyway), `/svadba.ics` static, admin dynamic. No `force-dynamic`, no cookies/headers read in guest layouts.
- Images: `next/image` with static imports, `sizes`, `quality 80`, blur placeholders, lazy below the fold; AVIF/WebP enabled; drawings served as SVG with a day of cache plus a week stale-while-revalidate; static chunks `immutable`.
- Runtime: every effect cleans up (`MapCar`, `RevealObserver`, `AnchorScroll`, `Nav`, `PaletteStory`, `RouteTimeline`, `RepliesChart`); scroll handlers are passive and coalesced into one rAF; the car animates `transform`, reveals animate `opacity`/`translate`. The only layout-property animations are the two `<details>` open transitions on `height` (`motion.css:127,131,214`), which is the standard technique for that element.
- Fonts are subsetted to `latin` + `latin-ext` (Slovak diacritics covered) and only the weights in use are requested.

### C. Maintainability and code quality

#### MNT-001 · Medium · Confirmed · Secret-reading modules are not guarded against client import

- **Location:** `src/lib/auth.ts`, `session.ts`, `db.ts`, `sheet.ts`, `answers.ts`, `invites.ts`, `mirror.ts`, `content.ts` (comments say "Server-only"; the `server-only` package is not installed).
- **Evidence:** `grep -rn "server-only" src` finds nothing. Today no client component imports them (the bundles contain no secret names), so this is protection against the next refactor, not a leak.
- **Proposed fix:** `npm i server-only` (zero runtime, maintained by Vercel) and `import "server-only";` at the top of those eight files. The build then fails if a `"use client"` file pulls them in. **Effort:** S. **Test:** the build itself.

#### MNT-002 · Medium · Confirmed · Tests cover pure helpers only

- **Location:** `tests/` (6 files, 30 tests).
- **Evidence:** Covered: `parseRsvp`, `submissionKey`, `isPastDeadline`, `createToken`/`verifyToken`, `createLimiter`/`clientIp`, `records` (matching, totals, CSV, bulk), `ics`, `Code.gs` via the fake. Not covered: `src/lib/answers.ts`, `invites.ts`, `content.ts`, `site-content.ts` validators (the gate for everything the couple can publish), `mirror.ts`, `sheet.ts`, `calendar.ts`, `auth.ts` (`passwordMatches`, config checks), the export route, the admin actions' authorization, and the migration path in `db.ts`.
- **Highest-value tests to add, in order:**
  1. `tests/authz.test.ts`: start the built app (or a dev server) in a child process and assert that every `/admin*` URL and every action id from the server-reference manifest answers 307/redirect without a cookie, and that `/admin/export/x` is 401 (what this review did by hand).
  2. `tests/store.test.ts` with `TURSO_DATABASE_URL=file:` in a temp dir: create/update/delete answers and invites, duplicate `submission` returns the same id, `deleteInvite` unlinks answers, deletion with no Sheet configured hard-deletes (SEC-002), and the `MIGRATIONS` loop bumps `user_version`.
  3. `tests/site-content.test.ts`: each `check*` accepts the defaults from `src/content`, rejects over-long fields, unknown drawings/tints, non-https playlist URLs, a deadline after the wedding, and produces errors keyed by path.
  4. `tests/mirror.test.ts`: `sheetUpsert`/`sheetDelete` against a local `http` server that returns 500, HTML, `{ok:false}`, or hangs past the timeout → `sheet_pending` stays 1 and nothing throws.
  5. `tests/export.test.ts`: call the route handler with a signed cookie and without; assert `no-store`, the four kinds, 404 for others, and that a name starting with `=` is prefixed in the body.
  6. `tests/calendar.test.ts`: all-day vs timed event, UTC offset, `URL:` only with `NEXT_PUBLIC_SITE_URL`.
- Time-dependence: `isPastDeadline`, `daysUntil`, `repliesByDay` and `ago` take `now` as a parameter; the existing tests pass fixed times. Nothing flaky was seen in three runs.

#### MNT-003 · Low · Confirmed · Node version is not enforced

- **Location:** `.nvmrc` (24), `package.json` `engines` (24.x), this machine ran 25.6.1 for every check and the production build.
- **Impact:** The deploy builds on whatever `node` is active; a future Node major could change behaviour between local build and Vercel's runtime (24.x per README).
- **Proposed fix:** `.npmrc` with `engine-strict=true`, and `nvm use` in the deploy instructions or a check at the top of the `deploy` script (`node -e 'process.version.startsWith("v24") || process.exit(1)'`). **Effort:** S.

#### MNT-004 · Low · Confirmed · The deploy script ships the working tree, not a commit

- **Location:** `package.json:13` (`deploy`), `CLAUDE.md` ("only a committed and pushed state").
- **Evidence:** `vercel build` uses the files on disk; nothing refuses a dirty tree or records the commit. Rollback is possible through Vercel's "Promote to Production" on a previous deployment but is not written down.
- **Proposed fix:** Prefix the script with `git diff --quiet && git diff --cached --quiet || (echo 'commit first' && exit 1)`, pass `--meta commit=$(git rev-parse --short HEAD)` to `vercel deploy`, and add a "Rollback" paragraph to the README (promote the previous deployment; content edits live in the DB and survive). **Effort:** S.

#### MNT-005 · Low · Confirmed · Validation limits live in three places

- **Location:** `src/lib/rsvp.ts:4` (`LIMITS`), `google-sheet/Code.gs:22` (`LIMITS`), `src/lib/records.ts:44` (`INVITE_LIMITS`), `src/lib/site-content.ts:34`.
- **Evidence:** The README asks to keep them in step by hand. `Code.gs` cannot import TypeScript, so full sharing is impossible, but drift is silent.
- **Proposed fix:** A test that parses the `var LIMITS = {...}` line out of `Code.gs` and asserts equality with `LIMITS`/`INVITE_LIMITS`. **Effort:** S.

#### MNT-006 · Low · Confirmed · Small duplications and loose checks

- `guarded()` is copied between `answers.ts:43-52` and `invites.ts:37-45`; `str()` and the `list` JSON helper too. Move them to `db.ts`.
- `id()` in `admin/actions.ts:25-28` accepts any 36 characters of `[0-9a-f-]`; reuse the UUID regex from `rsvp.ts:90`. Harmless (parameterised, `rowsAffected` checked) but sloppy.
- `check()` in `content.ts:26-35` uses a cast chain; a `Record<ContentKey, (v: unknown) => Checked<…>>` table reads better.
- `ContentEditors.tsx:142` re-parses the JSON it built one line earlier; keep the object instead.
- **Effort:** S each.

#### MNT-007 · Low · Confirmed · `check-assets.mjs` does not cover the drawings

- **Location:** `scripts/check-assets.mjs:11-14`.
- **Evidence:** It checks the three photos and the six palette masks. The 34 SVGs under `public/art` are tracked in git, so a fresh clone has them, but a manifest entry in `art.generated.ts` without its file would only show as a 404 at runtime.
- **Proposed fix:** Iterate `drawings` from `src/lib/art.generated.ts` and check `public/art/<ink>/<name>.svg` too. **Effort:** S.

#### MNT-008 · Info · Confirmed · Documentation and operability

- README and `SETUP.md` are accurate and unusually complete; `.env.example` lists all eight variables the code reads (`NEXT_PUBLIC_SITE_URL`, `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `RSVP_SHEET_URL`, `RSVP_SHEET_SECRET`, `RSVP_SHEET_VIEW_URL`, `ADMIN_PASSWORD`, `ADMIN_SESSION_SECRET`) with no values. Two statements need correcting after the fixes above: the Firewall rule sentence (`README.md:62,107`) and the claim that deleting in `/admin` removes data from both places (`SETUP.md:54`), which is true only with the Sheet connected.
- Backups: the Sheet is a readable copy and CSV exports exist; there is no scheduled database backup. See Open questions.

#### MNT-009 · Info · Confirmed · Architecture, types, errors, accessibility

- Boundaries are clean: `content/` is data, `lib/` is logic (pure modules separated from DB/Sheet modules by comment), `components/` renders; server actions live beside their routes; business rules (matching, totals, CSV) are pure and tested.
- Types: no `any`, no unchecked `JSON.parse` on untrusted input (DB and form values are re-validated at runtime by `toAnswer`, `toInvite`, `check*`, `parseRsvp`). The seven non-null assertions follow a `has()`/`get()` pair or an `if` guard.
- Errors: actions return discriminated `status` objects; storage returns `StoreResult`; user messages are Slovak and generic, logs carry the technical message only. The `syncSheet` action returns counts instead of throwing.
- Accessibility in markup (covered in depth by the UI/UX review): labelled inputs, `fieldset`/`legend`, `aria-describedby` for hints and errors, `role="alert"`/`status`, skip link, `sr-only` text, a native `<dialog>` drawer, `scope` on table headers, visually hidden data tables behind charts.
- Dead code: `sheetList` (`sheet.ts:67`) is exported and unused.

## 6. Fix plan

Commit-sized units; each line is one commit unless noted.

**Phase 0 · Before guests use the site**

1. `Rate-limit login durably and on every path` — SEC-001: Firewall rule change (settings, not code) + `login_attempts` table in `db.ts` + check in `login()` + README update. Depends on nothing. Risk: a bug here can lock the couple out; test with the file DB first.
2. `Hard-delete answers and invites when no Sheet is configured` — SEC-002 + `SETUP.md` wording. Independent.
3. `Guard server modules with server-only` — MNT-001. Independent; the build is the test.

**Phase 1 · High-value fixes and quick wins**

4. `Add authorization and storage tests` — MNT-002 items 1–3 (one commit per test file). Depends on 2 for the deletion case.
5. `Drop the global login counter` — SEC-003. After 1.
6. `Check auth in loadBoard and the content page` — SEC-005. Independent.
7. `Refuse to deploy a dirty tree and record the commit` — MNT-004 + README rollback paragraph. Independent.
8. `Enforce Node 24` — MNT-003. Independent.
9. `Cap action body size at 64 kB` — SEC-006. Independent; verify the 300-line bulk invite paste still fits.

**Phase 2 · Hardening and performance**

10. `Serve the coming-soon gate from next.config rewrites; proxy only /admin` — PERF-001. Needs one build with `comingSoon` on and one off; deploy while the gate is still on so the behaviour is visible.
11. `Revalidate the calendar file and the RSVP page on content saves` — PERF-004. Independent.
12. `Load the italic face without preload` — PERF-002. Independent; visual check of the hero ampersand and kickers.
13. `Add mirror, export and calendar tests` — MNT-002 items 4–6.
14. `Filter deleted rows from the duplicate-key lookup` — SEC-009.
15. `Add iat and a sign-out-everyone cut-off to the session token` — SEC-004 (optional).

**Phase 3 · Refactors**

16. `Share guarded/str helpers between answers and invites; table-driven check()` — MNT-006.
17. `Assert Code.gs limits match the TypeScript limits` — MNT-005.
18. `Check drawings in check-assets` — MNT-007.
19. `Remove sheetList; add !.env.example to the root .gitignore` — housekeeping.

## 7. Strengths to keep

- Server-side checks on every mutation and export, independent of the proxy (confirmed for all 13 actions and all admin routes).
- Constant-time password and HMAC comparisons; tokens tied to the current password; cookie scoped to `/admin` with `SameSite=Strict`.
- Parameterised SQL everywhere; schema created idempotently; migrations append-only with `user_version`.
- Two-tier CSP: static guest pages with a baseline policy, `/admin` with per-request nonce + `'strict-dynamic'` and a hashed boot script; full header set on every route including 404 and static assets.
- Formula neutralisation in both CSV and the Sheet, plain-text columns in the Sheet, the honeypot, the submission key for idempotent retries, and "sent" only after the DB confirms.
- The Sheet mirror off the request path (`after()`), with pending flags and a manual sync, and the same `Code.gs` executed in tests through a small fake.
- Static rendering with ISR where a date matters; `next/image` with sizes and blur placeholders; eager/high-priority hero drawing; cleaned-up observers and passive listeners.
- Honest documentation: README, SETUP and inline comments describe what the code does, including its limits (the per-instance limiter), and `.env.example` is complete with no values.
- Guest data never in logs or error pages; `robots: noindex`; privacy text on the form that states who sees the data and when it is deleted.

## 8. Open questions

1. **Retention:** who deletes the data three months after the wedding, and should the app help (a one-click "Vymazať všetko" that empties both tables and the Sheet, or at least a banner in `/admin` after the promised date)?
2. **Second factor:** with one shared password, is a second factor wanted (a TOTP app shared by both, or Vercel Authentication/password protection in front of `/admin` on a paid plan)? SEC-001's durable limit may be enough for a site that is live for a few months.
3. **Firewall rule:** will you change the rule to all POSTs, or to requests with a `next-action` header? The free plan allows one rule, so pick the broader one.
4. **E-mail notifications:** `NOTIFY_EMAIL` sends guest names through Gmail per answer; keep it off, or accept that as a third place guest data appears?
5. **Backups:** Turso's free plan has limited restore options; is the Google Sheet plus an occasional CSV export enough as the backup, and who runs the export?
6. **Node and deploy hygiene:** are you fine with a pre-deploy check that refuses a dirty tree and a wrong Node major, or does that get in the way of quick fixes on the day?
7. **Fonts:** is the Fraunces optical-size axis part of the design, or can it go for a smaller download?
