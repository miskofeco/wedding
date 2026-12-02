# Public site, private test site and admin app

| Address | Vercel project | What visitors see |
| --- | --- | --- |
| `baskamisko.sk` → `www.baskamisko.sk` | `wedding-site` | The full public invitation and RSVP (and `/admin`, still working) |
| `test.baskamisko.sk` | `wedding-site-test` | A password prompt, then the full invitation |
| `admin.baskamisko.sk` | `wedding-site-admin` | Only the admin, on the public data, installable as a phone app |

Websupport manages DNS. Vercel hosts all three and provides HTTPS. The projects build the same source separately with their own Production settings. `npm run deploy` publishes the ones whose code changed since their last release (section 4). Git pushes do not deploy; the photos and masks exist only on this computer.

`wedding-site` is connected to the GitHub repository and its Root Directory is the repository root. That is why the repository root has its own `vercel.json` that turns off Git deployments, alongside the one in `wedding-site/`. Without it, every push to `main` starts a Git build that fails. Don't run `vercel link --repo`: a `.vercel/repo.json` in the repository root makes the CLI pull the public project's settings into the wrong folder, and `npm run deploy` stops with "Missing pulled settings for wedding-site".

`wedding-site/vercel.json` pins the functions of all three projects to `lhr1` (London), next to the Supabase pooler in eu-west-2. Every admin page and RSVP makes a few dozen sequential database round trips, so Vercel's default region (`iad1`, Washington) adds seconds to each page. Keep the two in the same region if either moves.

## 1. Create the test project in Vercel, once

In Terminal:

```bash
cd /Users/miskofeco/Desktop/Svadba/wedding-site
nvm use
npx vercel@63.1.2 login
npx vercel@63.1.2 project create wedding-site-test --scope team_ElwZ8rmeMatNgafWBZ8q3lLJ
```

This creates a separate project in the existing team. In the Vercel dashboard, open **wedding-site-test**:

1. Under **Settings → Build and Deployment**, choose **Next.js** as Framework Preset and **24.x** as Node.js Version. Leave Root Directory empty: the deploy command runs from `wedding-site/`. Leave the install/build/output overrides at their defaults. Some dashboard versions put Node.js Version under General.
2. Under **Settings → Environment Variables**, add the values below. Select **Production** for each. The test project uses Vercel's Production environment because its custom domain should always follow its latest release.
3. Under **Settings → Domains**, add **test.baskamisko.sk**, assigned to **Production**, with no redirect. Copy the exact CNAME value Vercel shows for it; you need it in step 3.

Do not attach `test.baskamisko.sk` to the existing `wedding-site` project: that would serve its public build, without the password gate.

## 2. Set the two projects' environment variables

| Variable | `wedding-site` → Production | `wedding-site-test` → Production |
| --- | --- | --- |
| `SITE_VARIANT` | `public` | `test` |
| `NEXT_PUBLIC_SITE_URL` | `https://www.baskamisko.sk` (already configured) | `https://test.baskamisko.sk` |
| `TEST_SITE_PASSWORD` | Leave unset | A unique password of at least 16 characters |
| `RSVP_CODE` | The code printed on the invitation, at least 6 letters or digits | Any test code, at least 6 letters or digits |
| `ADMIN_PASSWORD` | Keep the existing value | A separate admin password, at least 12 characters |
| `ADMIN_SESSION_SECRET` | Keep the existing value (it also signs the RSVP code cookie; without it nobody gets past the code prompt) | A separate random secret, at least 32 characters |
| `SUPABASE_DATABASE_URL` | Secret for `wedding_public_app` | Secret for `wedding_test_app` |
| `REVALIDATE_SECRET` | The same secret as in `wedding-site-admin` (section 5) | Leave unset |
| `ADMIN_ONLY` | Never set | Never set |

Enter secrets directly in Vercel. Never commit them or use a `NEXT_PUBLIC_` prefix for a password. You can generate a password or session secret with `openssl rand -base64 48`; store it in your password manager.

`wedding-site-test` uses its own role and schema in Supabase for working RSVP and admin testing. It starts with the source content defaults until test content is saved. A visual preview can still render without a database, but RSVP submissions need a database to be accepted.

## Connect both sites to Supabase

1. Use the `baskamisko` Supabase project (`dmsalpxewsfmuhtixiey`). The [SQL migration](supabase/migrations/20261201202829_wedding_postgres.sql) creates `wedding_public` and `wedding_test`, four RLS-enabled tables for each, and a role per site. The schema was applied through the dashboard SQL Editor. If managing it later with the CLI, link to `baskamisko`, then record the already-applied migration with `npx supabase@3.5.0 migration repair 20261201202829 --status applied --remote` before using `db push`. Later migrations in `supabase/migrations/` (e.g. [potential invitations](supabase/migrations/20261202120000_potential_invites.sql), [accommodation](supabase/migrations/20261202180000_lodging.sql), [answer outcomes](supabase/migrations/20261203090000_answer_outcomes.sql): `answers.uncounted`, `answers.standing`, `answers.kept_at` and the `settled` table, [activity log](supabase/migrations/20261204090000_activity.sql): the `activity` table) must be applied to both schemas the same way **before** deploying the code that needs them; the invitation forms fail to save until then, and „Ubytovanie“ shows a notice and stays read-only until its `lodging` table exists; without the answer-outcomes one, answers still load, but „Nepočítať“, „Vrátiť“, „Ponechať túto“ and „Označiť ako vyriešené“ fail to save; without the activity one, everything works, but nothing is logged and „Aktivita“ shows a notice.
2. In [Supabase Connect](https://supabase.com/dashboard/project/dmsalpxewsfmuhtixiey), copy the **Session pooler** settings for an operator connection. Download the [Supabase root certificate](https://supabase-downloads.s3-ap-southeast-1.amazonaws.com/prod/ssl/prod-ca-2021.crt) and use `psql` with the existing project database password.

   ```bash
   psql 'host=aws-0-eu-west-2.pooler.supabase.com port=5432 dbname=postgres user=postgres.dmsalpxewsfmuhtixiey sslmode=verify-full sslrootcert=/path/to/prod-ca-2021.crt gssencmode=disable' -W
   ```

   Run `\password wedding_public_app` and `\password wedding_test_app` to set different random passwords. Enable connections with `ALTER ROLE wedding_public_app LOGIN;` and `ALTER ROLE wedding_test_app LOGIN;`.
3. Use **Transaction pooler** for the application URLs at `aws-0-eu-west-2.pooler.supabase.com:6543`, database `postgres`. Set the username to `wedding_public_app.dmsalpxewsfmuhtixiey` or `wedding_test_app.dmsalpxewsfmuhtixiey` and use the matching URL-encoded password. Keep one URL per site. The app uses verified TLS and applies each site's search path inside the transaction.
4. Add `SUPABASE_DATABASE_URL` as a **Production** Secret in [wedding-site-test](https://vercel.com/miskofecos-projects/wedding-site-test/settings/environment-variables) using the test URL. Add the public URL in [wedding-site](https://vercel.com/miskofecos-projects/wedding-site/settings/environment-variables). Deploy test first and verify a test RSVP appears in its admin. Then run `npm run deploy:public` and verify the invitation, `/rsvp` and `/admin`.

The hosted sites start with fresh Supabase data. The admin CSV exports read from the matching Supabase schema.

The browser login is **username `test`**, password **the value of `TEST_SITE_PASSWORD`**. It protects the whole test deployment, including assets, form actions, admin and generated `vercel.app` URLs. Admin still requires its own login after this prompt. At runtime a missing/short password returns 503 rather than opening the site. To sign out of HTTP Basic authentication, close the private browsing session. Changing the password requires a new deploy. `npm run dev` skips the prompt, even with `SITE_VARIANT=test`; any build, local or deployed, enforces it.

The application supplies this password gate on Hobby. Vercel's separate [built-in Password Protection](https://vercel.com/docs/deployment-protection/methods-to-protect-deployments/password-protection) is a paid Pro/Enterprise feature. Keep the test project's default **Standard Protection** for Vercel Authentication if you want generated deployment URLs to require Vercel login too. If you choose **All Deployments**, visitors to the custom test domain will also need a Vercel account, before the application's password prompt.

### Local builds and Secrets

Set `SITE_VARIANT` and `NEXT_PUBLIC_SITE_URL` as **Config**. Keep passwords, session secrets and database URLs as **Secret**. Vercel doesn't return a Secret's value when pulling Production settings; the CLI writes `[SENSITIVE]`. The deploy script recognizes that marker, so the test password, `RSVP_CODE`, `ADMIN_PASSWORD` and `ADMIN_SESSION_SECRET` can remain Secrets. They are needed only at runtime, where Vercel supplies the actual values. For a write-only value, the setup check confirms presence; the deployed site enforces its minimum length.

Database credentials can also stay as Secrets. Put the matching `SUPABASE_DATABASE_URL` in the ignored `.vercel/build-public.env` or `.vercel/build-test.env` to include existing admin content edits in the initial static build. Without the local file the build uses source defaults. Vercel supplies the runtime credential for RSVP and admin, and a save in admin refreshes the guest pages. The deploy script reads only the database credentials from these files and only when Vercel returns `[SENSITIVE]`. Keep the files out of git and restrict their permissions to your user.

The script clears the downloaded environment file before each pull because the CLI otherwise preserves keys from the previous project. Each build uses only its own downloaded values and its explicitly selected database build values; original local settings are restored afterwards.

Source: [Vercel Config and Secret variables](https://vercel.com/docs/environment-variables/sensitive-environment-variables).

## 3. Add the subdomain at Websupport

1. Sign in at [Websupport WebAdmin](https://admin.websupport.sk/).
2. In **Služby**, open **baskamisko.sk**.
3. Open **DNS** in the left menu, then **CNAME**.
4. Choose **Vytvoriť nový záznam**.
5. Fill in:

   | Field | Value |
   | --- | --- |
   | Pre adresu | `test` (the completed name should be `test.baskamisko.sk`) |
   | Hodnota | The exact CNAME target Vercel showed for the test domain |
   | TTL | `600` seconds |
   | Poznámka | Optional, e.g. `Vercel test site` |

6. Save. If a record already exists for exactly `test.baskamisko.sk`, replace conflicting A/AAAA/CNAME records for **test only**.
7. Return to **Vercel → wedding-site-test → Settings → Domains** and refresh until it shows **Valid Configuration** and HTTPS is ready. Websupport says DNS changes can take up to two hours.

Use the target from Vercel, without `https://` or a path. It is a hostname, not an IP address. Keep the existing root (`@`) and `www` records, nameservers and mail records. This setup needs a DNS record; it does not need a Websupport hosting folder, FTP upload, web forwarding or a separate Websupport SSL certificate.

Source: [Websupport's CNAME instructions](https://www.websupport.sk/podpora/kb/cname-zaznamy/). [Vercel domain setup](https://vercel.com/docs/domains/working-with-domains/add-a-domain) explains the project assignment and required DNS values.

## 4. Check setup, then deploy

From `wedding-site/`, with Node 24:

```bash
npm run deploy:check
npm run deploy
```

| Command | What it releases |
| --- | --- |
| `npm run deploy` | Every project whose output changed since its last release from this computer |
| `npm run deploy:all` | All three, changed or not |
| `npm run deploy:public` / `deploy:test` / `deploy:admin` | Only that project |
| `npm run deploy:check` | Nothing; checks all three projects' settings |

`deploy:check` pulls and checks the Production settings without building or deploying. It reports missing project settings, including the Supabase secret, RSVP code, admin password, admin session secret, refresh secret, `ADMIN_ONLY` and test password. The project names and team are in `deploy-targets.json`.

`deploy` requires committed, pushed site changes. It compares the pushed commit with the commit each project last received from this computer (recorded in the ignored `.vercel/deployed.json`):

- Only tests, scripts, migrations and Markdown changed: nothing is deployed.
- Only guest pages changed (`src/app/(site)/`, `pripravujeme/`, `svadba.ics/`, `api/`, the share image, masks): test and public. The admin project serves none of it.
- Anything else, including `/admin`, `src/lib/`, styles and settings files: all three, since public and test serve `/admin` too.
- A project with no record (the first run, a new computer): released.

Git can't see the photos, masks, icons or Vercel environment variables. After changing those, run `npm run deploy:all` or the single-project command.

The selected projects are checked first, then built and deployed in the order test, public, admin (public first, so the refresh endpoint the admin calls exists), recording the same commit on each. Each build uses its own project's variables. It restores this computer's original Vercel settings afterwards. A local lock prevents overlapping deploy/check commands from mixing their build output. If an interrupted command leaves `.vercel/deploy.lock` behind, remove that empty folder after confirming no deploy is still running.

The releases are sequential. If a later release fails, the earlier ones keep the new version and the failed one keeps its previous version. Fix the reported issue and run `npm run deploy` again: it releases only the projects still behind.

Afterwards, open a private browser window and verify:

- `https://baskamisko.sk` redirects to `https://www.baskamisko.sk` and shows the full invitation. `/rsvp` shows the invitation-code form.
- `https://test.baskamisko.sk` asks for the test credentials. Canceling or entering the wrong password must not reveal the invitation.
- After signing in, the full invitation and `/rsvp` open. `/admin` still asks for its separate admin login.
- Submit a test RSVP and verify it appears only in the test admin and database.

Local checks: `npm test`, `npm run lint`, `npm run typecheck`, and `npm run test:preview`. The last command builds both variants with throwaway settings and checks the password gate, pages, assets, form requests, admin login and public invitation access. It needs the local photos/masks and never connects to the real database or Sheet.

## 5. Admin app at admin.baskamisko.sk

`wedding-site-admin` builds the same app with `ADMIN_ONLY=1`. `src/proxy.ts` then sends `/` to `/admin`, serves only `/admin`, Next.js assets, the drawings and the icon, and answers 404 to everything else. It uses the public Supabase role, so it shows the same invitations and answers as `www.baskamisko.sk/admin`, which keeps working. Invitation links and „Zobraziť web“ point to `www.baskamisko.sk`.

Guest pages are static and each project caches its own. After a save or reset in „Obsah webu“, the admin project calls `POST https://www.baskamisko.sk/api/revalidate` with `REVALIDATE_SECRET`, so the public site rebuilds the programme, requests, FAQ, deadline and calendar file. If that call fails, the editor says so and offers „Obnoviť web znova“, which retries without saving.

### 5.1 Create the project, once

```bash
cd /Users/miskofeco/Desktop/Svadba/wedding-site
nvm use
npx vercel@63.1.2 project create wedding-site-admin --scope team_ElwZ8rmeMatNgafWBZ8q3lLJ
```

In the Vercel dashboard, open **wedding-site-admin**:

1. **Settings → Build and Deployment:** Framework Preset **Next.js**, Node.js Version **24.x**, Root Directory empty, no overrides. Don't connect the Git repository.
2. **Settings → Environment Variables**, all for **Production** only:

   | Variable | Value | Type |
   | --- | --- | --- |
   | `ADMIN_ONLY` | `1` | Config |
   | `SITE_VARIANT` | `public` | Config |
   | `NEXT_PUBLIC_SITE_URL` | `https://www.baskamisko.sk` (the guest site, used for invitation links) | Config |
   | `SUPABASE_DATABASE_URL` | The same `wedding_public_app` URL as in `wedding-site` | Secret |
   | `ADMIN_PASSWORD` | The admin password, at least 12 characters (the same as `wedding-site`'s is fine) | Secret |
   | `ADMIN_SESSION_SECRET` | A **new** random secret, `openssl rand -base64 48` | Secret |
   | `REVALIDATE_SECRET` | A new random secret, `openssl rand -base64 48`; the **same value** goes into `wedding-site` | Secret |
   | `RSVP_SHEET_URL`, `RSVP_SHEET_SECRET`, `RSVP_SHEET_VIEW_URL` | Copy from `wedding-site` if you use the Google Sheet | Secret |

   Leave `RSVP_CODE` and `TEST_SITE_PASSWORD` unset.
3. Open **wedding-site** → **Settings → Environment Variables** and add `REVALIDATE_SECRET` (Production, Secret) with the same value. Never set `ADMIN_ONLY` there or in `wedding-site-test`: the deploy check refuses it, because it would replace the invitation with the admin.
4. Optional: put the public database URL in `.vercel/build-admin.env` (`SUPABASE_DATABASE_URL="…"`, permissions `chmod 600`), like `build-public.env` in section 2. The admin pages read the database per request, so it isn't needed.

### 5.2 Deploy, then add the domain

```bash
npm run deploy:check
npm run deploy:public
npm run deploy:admin
```

`deploy:public` brings the refresh endpoint and the secret to the public site; `deploy:admin` publishes the admin. Then, in **wedding-site-admin → Settings → Domains**:

1. **Add Domain** → `admin.baskamisko.sk` → assigned to **Production**, no redirect.
2. Vercel shows it as **Invalid Configuration** with a DNS record to add: type **CNAME**, name `admin`, and a value such as `xxxxxxxx.vercel-dns-017.com`. Copy that exact value.

Don't add `admin.baskamisko.sk` to `wedding-site` or `wedding-site-test`.

### 5.3 Add the CNAME at Websupport

1. Sign in at [Websupport WebAdmin](https://admin.websupport.sk/), open **Služby → baskamisko.sk → DNS → CNAME**.
2. **Vytvoriť nový záznam**:

   | Field | Value |
   | --- | --- |
   | Pre adresu | `admin` (the completed name is `admin.baskamisko.sk`) |
   | Hodnota | The exact CNAME target from Vercel, without `https://` or a trailing path |
   | TTL | `600` |
   | Poznámka | Optional, e.g. `Vercel admin` |

3. Save. If any A, AAAA or CNAME record already exists for exactly `admin`, delete it. Leave `@`, `www`, `test` and the mail records alone.
4. Back in Vercel → Domains, refresh until `admin.baskamisko.sk` shows **Valid Configuration** and a certificate. That usually takes minutes; Websupport allows up to two hours.

### 5.4 Verify

- `https://admin.baskamisko.sk` opens the admin login; `https://admin.baskamisko.sk/rsvp` is 404.
- Sign in. The same answers and invitations appear as on `https://www.baskamisko.sk/admin`. Edit a guest on one, reload the other.
- „Obsah webu“ → change a programme line → „Uložiť a zverejniť“ shows „Uložené…“, without the red refresh warning, and `https://www.baskamisko.sk/#program` shows the change on reload. Change it back.
- „Zobraziť web“ and the invitation links open `www.baskamisko.sk`.
- Sign out and in again from the installed app (below).

### 5.5 Install on a phone

The manifest (`/admin/manifest.webmanifest`) and the Apple touch icon are linked only from the admin pages, so the invitation itself never offers an install. There is no service worker: the admin works online only and keeps no guest data offline.

- **iPhone:** open `https://admin.baskamisko.sk` in Safari → Share → **Add to Home Screen** → keep **Open as Web App** on → Add.
- **Android:** open it in Chrome → menu ⋮ → **Install app** (or **Add to Home screen**).

The installed app keeps its own cookies, so sign in once inside it. The login lasts a week, like in the browser. „Odhlásiť všetky zariadenia“ signs it out too.

The icons are `public/admin/apple-touch-icon.png` (180 px), `icon-192.png` and `icon-512.png`. They aren't in git. `npm run icons` renders them from `scripts/app-icon.html`, the header's B & M in Fraunces, ivory on the sidebar ink with a butter ampersand. The build stops if they are missing. Phones cache home-screen icons: after a change, remove and re-add the app.

## Public invitation launch

`comingSoon` is `false` in `src/content/launch.ts`. The public domain serves the full invitation and RSVP. To restore the holding page, set it to `true`, commit and push, then run `npm run deploy:public`. The test project stays password-protected. Roll back each project independently from its Vercel Deployments screen.
