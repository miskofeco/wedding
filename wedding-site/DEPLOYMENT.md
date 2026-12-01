# Public site and private test site

| Address | Vercel project | What visitors see |
| --- | --- | --- |
| `baskamisko.sk` → `www.baskamisko.sk` | `wedding-site` | The existing coming-soon page |
| `test.baskamisko.sk` | `wedding-site-test` | A password prompt, then the full invitation |

Websupport manages DNS. Vercel hosts both sites and provides HTTPS. The two projects build the same source separately with their own Production settings. `npm run deploy` publishes both. Git pushes do not deploy; the photos and masks exist only on this computer.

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

Do not attach `test.baskamisko.sk` to the existing `wedding-site` project: that would serve its coming-soon build.

## 2. Set the two projects' environment variables

| Variable | `wedding-site` → Production | `wedding-site-test` → Production |
| --- | --- | --- |
| `SITE_VARIANT` | `public` | `test` |
| `NEXT_PUBLIC_SITE_URL` | `https://www.baskamisko.sk` (already configured) | `https://test.baskamisko.sk` |
| `TEST_SITE_PASSWORD` | Leave unset | A unique password of at least 16 characters |
| `RSVP_CODE` | The code printed on the invitation, at least 6 letters or digits | Any test code, at least 6 letters or digits |
| `ADMIN_PASSWORD` | Keep the existing value | A separate admin password, at least 12 characters |
| `ADMIN_SESSION_SECRET` | Keep the existing value | A separate random secret, at least 32 characters |
| `SUPABASE_DATABASE_URL` | Secret for `wedding_public_app` | Secret for `wedding_test_app` |
| `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `RSVP_SHEET_*` | Legacy settings during migration | Legacy settings during migration, if previously configured |

Enter secrets directly in Vercel. Never commit them or use a `NEXT_PUBLIC_` prefix for a password. You can generate a password or session secret with `openssl rand -base64 48`; store it in your password manager.

`wedding-site-test` uses its own role and schema in Supabase for working RSVP and admin testing. It starts with the source content defaults until test content is saved or imported. A visual preview can still render without a database, but RSVP submissions need a database to be accepted.

## Migrate both sites to Supabase

1. Use the `baskamisko` Supabase project (`dmsalpxewsfmuhtixiey`). The [SQL migration](supabase/migrations/20261201202829_wedding_postgres.sql) creates `wedding_public` and `wedding_test`, four RLS-enabled tables for each, and a role per site. The schema was applied through the dashboard SQL Editor. If managing it later with the CLI, link to `baskamisko`, then record the already-applied migration with `npx supabase@3.5.0 migration repair 20261201202829 --status applied --remote` before using `db push`.
2. In [Supabase Connect](https://supabase.com/dashboard/project/dmsalpxewsfmuhtixiey), copy the **Session pooler** settings for an operator connection. Download the [Supabase root certificate](https://supabase-downloads.s3-ap-southeast-1.amazonaws.com/prod/ssl/prod-ca-2021.crt) and use `psql` with the existing project database password.

   ```bash
   psql 'host=aws-0-eu-west-2.pooler.supabase.com port=5432 dbname=postgres user=postgres.dmsalpxewsfmuhtixiey sslmode=verify-full sslrootcert=/path/to/prod-ca-2021.crt gssencmode=disable' -W
   ```

   Run `\password wedding_public_app` and `\password wedding_test_app` to set different random passwords. Enable connections with `ALTER ROLE wedding_public_app LOGIN;` and `ALTER ROLE wedding_test_app LOGIN;`.
3. Use **Transaction pooler** for the application URLs at `aws-0-eu-west-2.pooler.supabase.com:6543`, database `postgres`. Set the username to `wedding_public_app.dmsalpxewsfmuhtixiey` or `wedding_test_app.dmsalpxewsfmuhtixiey` and use the matching URL-encoded password. Keep one URL per site. The app uses verified TLS and applies each site's search path inside the transaction.
4. For each site with existing data, create a private ignored file such as `.env.import-public` with `SUPABASE_DATABASE_URL`, the correct source `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN`, and optionally `RSVP_SHEET_URL` and `RSVP_SHEET_SECRET` to compare with the Sheet. Use a Turso read-only token. Include each site's own sources if it has separate data. The local `.data/svadba.db` and its Sheet are a separate source whose ownership should be verified before inclusion.

   ```bash
   npm run db:import -- --site=public --env=.env.import-public
   npm run db:import -- --site=public --env=.env.import-public --apply
   ```

   Repeat with `--site=test` and its own file if the test site has data to keep. Dry runs print counts and flag Sheet-only rows. After reviewing those rows, use `--include-sheet-only` on the dry run and apply if they should be imported. The Apps Script export reads ID-bearing rows. Rows missing an ID must be reconciled in the Sheet before importing. When a record exists in both sources, the legacy database version wins. It preserves per-person diet notes and site content. The importer refuses a nonempty destination, preserves IDs and submission keys, and checks row counts before committing. Keep writes paused on the old site from the final import until the new release is verified.
5. Add `SUPABASE_DATABASE_URL` as a **Production** Secret in [wedding-site-test](https://vercel.com/miskofecos-projects/wedding-site-test/settings/environment-variables) using the test URL. Deploy test first and check `/rsvp`, an admin edit, and the resulting rows in `wedding_test`. Then configure [wedding-site](https://vercel.com/miskofecos-projects/wedding-site/settings/environment-variables) with the public URL and run `npm run deploy:public`. Verify the coming-soon page and `/admin`, including counts and any edited content. Keep the existing sources during verification and retain a backup. A rollback to a legacy deployment after accepting Supabase writes requires reconciling those new writes first.

The Google Sheet stops receiving writes when Supabase is configured, including Apps Script email notifications if `NOTIFY_EMAIL` was in use. The admin CSV exports read from the active database.

The browser login is **username `test`**, password **the value of `TEST_SITE_PASSWORD`**. It protects the whole test deployment, including assets, form actions, admin and generated `vercel.app` URLs. Admin still requires its own login after this prompt. At runtime a missing/short password returns 503 rather than opening the site. To sign out of HTTP Basic authentication, close the private browsing session. Changing the password requires a new deploy.

The application supplies this password gate on Hobby. Vercel's separate [built-in Password Protection](https://vercel.com/docs/deployment-protection/methods-to-protect-deployments/password-protection) is a paid Pro/Enterprise feature. Keep the test project's default **Standard Protection** for Vercel Authentication if you want generated deployment URLs to require Vercel login too. If you choose **All Deployments**, visitors to the custom test domain will also need a Vercel account, before the application's password prompt.

### Local builds and Secrets

Set `SITE_VARIANT` and `NEXT_PUBLIC_SITE_URL` as **Config**. Keep passwords, session secrets and Sheet secrets as **Secret**. Vercel doesn't return a Secret's value when pulling Production settings; the CLI writes `[SENSITIVE]`. The deploy script recognizes that marker, so the test password can remain a Secret. It is needed only at runtime, where Vercel supplies the actual value. For a write-only password, the setup check confirms presence; the deployed gate enforces its minimum length.

Database credentials can also stay as Secrets. Put the matching `SUPABASE_DATABASE_URL` in the ignored `.vercel/build-public.env` or `.vercel/build-test.env` to include existing admin content edits in the initial static build. Without the local file the build uses source defaults. Vercel supplies the runtime credential for RSVP and admin, and a save in admin refreshes the guest pages. The deploy script reads only the database credentials from these files and only when Vercel returns `[SENSITIVE]`. Keep the files out of git and restrict their permissions to your user. Legacy deployments can use the two `TURSO_*` values for the same purpose.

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

`deploy:check` pulls and checks both projects' Production settings without building or deploying. It reports a missing project, variant, site URL or test password. The project names and team are in `deploy-targets.json`.

`deploy` requires committed, pushed site changes. It checks both projects first, then builds and deploys the test site, followed by the public site, recording the same commit on both. Each build uses its own project's variables. It restores this computer's original Vercel settings afterwards. A local lock prevents overlapping deploy/check commands from mixing their build output. If an interrupted command leaves `.vercel/deploy.lock` behind, remove that empty folder after confirming no deploy is still running.

The releases are sequential. If the test release succeeds but the public release fails, the test site has the new version and the public site keeps its previous version. Fix the reported issue and rerun, or update one target:

```bash
npm run deploy:public
npm run deploy:test
```

Afterwards, open a private browser window and verify:

- `https://baskamisko.sk` redirects to `https://www.baskamisko.sk` and shows coming soon. `/rsvp` also shows coming soon.
- `https://test.baskamisko.sk` asks for the test credentials. Canceling or entering the wrong password must not reveal the invitation.
- After signing in, the full invitation and `/rsvp` open. `/admin` still asks for its separate admin login.
- With a test database connected, a test RSVP appears only in the test admin/database (and test Sheet, if configured).

Local checks: `npm test`, `npm run lint`, `npm run typecheck`, and `npm run test:preview`. The last command builds both variants with throwaway settings and checks the password gate, pages, assets, form requests, admin login and public coming-soon rewrite. It needs the local photos/masks and never connects to the real database or Sheet.

## When the invitation is ready to open

Set `comingSoon` to `false` in `src/content/launch.ts`, commit and push, then run `npm run deploy`. The public domain will show the full invitation. The test project stays password-protected. Roll back each project independently from its Vercel Deployments screen.
