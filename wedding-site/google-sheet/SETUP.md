# Google Sheet setup for local development

Use a private throwaway Sheet to exercise the optional local mirror. Hosted test and public sites store RSVPs in Supabase.

## 1. Create the Sheet and the script

1. Create a new Google Sheet, for example „Svadba – odpovede“. Keep it private: share it only with each other.
2. Open **Extensions → Apps Script**.
3. Replace the contents of `Code.gs` with this folder's `Code.gs` and save.

## 2. Set the shared secret

1. Generate a long random string, for example with `openssl rand -hex 32`.
2. In Apps Script, open **Project Settings (gear) → Script properties → Add script property**.
3. Name it `RSVP_SECRET` and paste the string as its value. Save.

## 3. Deploy as a web app

1. Click **Deploy → New deployment**, choose the type **Web app**.
2. Set **Execute as: Me** and **Who has access: Anyone**. „Anyone“ is needed so the site's server can reach it. Every request without the secret is refused.
3. Click **Deploy** and allow the permissions Google asks for (access to this spreadsheet).
4. Copy the **Web app URL**. It ends in `/exec`.

The first answer creates a sheet tab „Odpovede“ with Slovak column headers, and the first invitation in `/admin` → „Pozvaní“ creates the tab „Pozvaní“. Don't rename the tabs or reorder their columns. Rows are matched by the „ID“ column, so leave it as it is. „Pozvánka“ (last column of „Odpovede“) holds the ID of the invitation an answer was assigned to by hand. „Mená hostí“ lists everyone coming, one name per line, the person who answered first. If you pasted an older `Code.gs` before this column existed, paste the new one, deploy a new version, and add a „Mená hostí“ column after „Počet hostí“ (or delete the tab so the next answer recreates it). „Dospelý / dieťa“ (the last column) has one line per name in „Mená hostí“, saying whether that guest is an adult or a child; it feeds the seating plan and portion sizes. If you paste this `Code.gs` over an older one, deploy a new version: missing headers are added to the existing tab by themselves, and older answers count as all adults. „Strava a alergie“ holds each guest's note: the note alone for one person, otherwise one „Meno: poznámka“ line per guest who wrote one. With an older `Code.gs` a long household note is cut at 500 characters, so paste this one and deploy a new version. „Záujem o penzión“ (the last column) is the household's non-binding answer about the guesthouse held for guests: „áno“, „nie“, or empty when they skipped it. Paste this `Code.gs` and deploy a new version for the column to appear; until then the site keeps working and the answer is only in `/admin`. „Kľúč odoslania“ is a technical key that stops a retried answer from being stored twice; leave it as it is. Sorting or filtering the rows in the Sheet is fine.

## 4. Optional: an e-mail for every answer

Add a second script property `NOTIFY_EMAIL` with your address. Every new answer sent from the website then sends a short e-mail: the name, yes or no, and the number of guests. The details stay in the Sheet. The first time, Google asks you to allow the script to send e-mail; redeploy (see "Updating the script later") after adding it.

## 5. Connect the site

Set these in `.env.local` for local testing:

| Variable | Value |
| --- | --- |
| `RSVP_SHEET_URL` | the Web app URL ending in `/exec` |
| `RSVP_SHEET_SECRET` | the same string as `RSVP_SECRET` |
| `RSVP_SHEET_VIEW_URL` | the normal link to the Sheet (optional, adds „Otvoriť tabuľku“ in /admin) |
| `ADMIN_PASSWORD` | the password you will use at `/admin`, at least 12 characters (a random passphrase) |
| `ADMIN_SESSION_SECRET` | another random string, at least 32 characters (`openssl rand -base64 48`) |

The local mirror uses the SQLite development database when `SUPABASE_DATABASE_URL` is unset.

Restart `npm run dev` after changing local variables. Then send one test RSVP from `/rsvp`, check it in `/admin` and in the Sheet, and delete it.

For an older local mirror, deploy the current `Code.gs` before testing. The script adds any missing headers.

## Updating the script later

After editing `Code.gs`, use **Deploy → Manage deployments → Edit (pencil) → Version: New version → Deploy**. This keeps the same URL. A brand-new deployment would get a new URL.

The current `Code.gs` ignores a copy older than the row already in the Sheet (by „Upravené“), so two syncs finishing out of order can't leave a stale row. An older script still works without this; paste the new one and deploy a new version to get it.

## Privacy

Use synthetic guest records in the local test database and Sheet. A deletion in the local admin removes the row from the Sheet and then from SQLite. If the Sheet is unavailable, the deleted row stays hidden in admin until „Synchronizovať“ can reach it.
