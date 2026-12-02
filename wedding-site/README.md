# Svadba Barbory a Michala — wedding site

Next.js 16 (App Router, TypeScript) build of the locked design in `../DESIGN.md` (prototype v7). One page in Slovak at `/`, an RSVP form at `/rsvp`, and a private `/admin` for the couple. The two deployed sites use separate Supabase Postgres schemas. Development can use a git-ignored libSQL file.

## Run it

```bash
npm install
npm run dev        # http://localhost:3000
npm run build      # production build (checks the photos and masks exist first)
npm run start      # serve the build
npm run lint
npm run typecheck
npm test           # validation, session, calendar, guest records, the database, content checks and Code.gs
npm run test:authz # builds and starts the site, then asks every admin page, export and action without a cookie, and checks the action body limit
```

GitHub Actions runs typecheck, lint and tests on every push (`.github/workflows/ci.yml`). It can't build, because the photos and masks are not in git; see Deploy.

Add `?static` to any URL to switch off motion (useful for screenshots).

## Where the facts go

Every unconfirmed fact is `null` in `src/content/` and shows a Slovak placeholder („Čas upresníme“, „Adresu doplníme“). The programme, „Pár prosieb“, the FAQ, the RSVP deadline, and the ceremony and party times can also be edited in `/admin` → „Obsah webu“; those edits are stored in the database and override the files, which stay as the defaults („Vrátiť na pôvodný obsah“ goes back to them). Fill the rest in as details arrive:

| What | File | Field |
| --- | --- | --- |
| Church name, address, ceremony time, map link | `src/content/places.ts` | `church.name`, `address`, `time`, `mapUrl` |
| Venue address, start time, map link | `src/content/places.ts` | `venue.address`, `time`, `mapUrl` |
| Programme and times | `src/content/events.ts` | one entry per moment, `time: "14:00"` |
| Accommodation | `src/content/stays.ts` | add `{ name, distanceKm, note, url }` |
| FAQ answers | `src/content/faq.ts` | `answer` |
| „Pár prosieb“ wording (arrive early, phones, confetti rule) | `src/content/requests.ts` | `requests`, `requestsIntro` |
| RSVP deadline | `src/content/rsvp.ts` | `deadline: "2027-04-30"` |
| Privacy note under the RSVP button (who sees it, what the kitchen gets, where, when it's deleted; the form adds how to ask for corrections) | `src/content/rsvp.ts` | `privacy` |
| Photo captions | `src/content/photos.ts` | `caption` |
| Palette meanings, dress-code wording | `src/content/palette.ts` | `paletteIntro`, `meaning` |
| „Zlatá hodina v Zlatníku“ wording (phases, moments, weather) | `src/content/light.ts` | `lightIntro`, `lightPhases`, `lightMoments`, `weather` |

Only add a `mapUrl` you have opened and checked. The ceremony is in Skrabské's only church; if it ever moves, update `places.ts`, the roads in `routes.ts` and the map layout in `Journey.tsx` together. The programme in `events.ts` is a proposal until replaced; the road on the page follows the array order.

## Countdown, calendar, map and golden hour

- **Countdown:** below the hero, counted in Slovak time and refreshed every minute. It shows „Dnes“ on the day and „Svoji“ afterwards. Without JavaScript it shows the date.
- **Add to calendar:** a Google Calendar link and `/svadba.ics` for Apple, Outlook and others, both built from `src/lib/calendar.ts`. The event is all-day until the ceremony time is set in `src/content/events.ts`, then it runs from the ceremony to 23:59. It includes both addresses and a reminder a week before. Set `NEXT_PUBLIC_SITE_URL` to add the site link to the description.
- **Map:** `src/components/sections/Journey.tsx`. It's drawn and not to scale, but oriented from the real village coordinates. Its links use `mapUrl` from `src/content/places.ts`. Accommodation is linked to its section until places to stay are confirmed.
- **Golden hour:** `src/components/sections/GoldenHour.tsx` with the client part `SunLive.tsx`. Its numbers come from `src/content/sun.ts`, which `npm run sun` (`scripts/sun-data.mjs`) generates offline. The script uses the sun algorithm in `src/lib/sun.ts`, the elevation and weather samples saved in `scripts/sun/` (each file names its source and fetch date), the barn's OpenStreetMap footprint and the U.S. Naval Observatory moonrise. Nothing is fetched while the site runs. The time the sun goes behind the hill is a terrain estimate (±10 min); if you check it on site, adjust `scripts/sun/terrain.json` or the copy.

## RSVP, database and admin

Supabase Postgres stores RSVP answers, the guest list („Pozvaní“), content edited in `/admin`, and rate-limit counters. Set `SUPABASE_DATABASE_URL` to the server-side connection URI for the site's own role. See [DEPLOYMENT.md](DEPLOYMENT.md#connect-both-sites-to-supabase) for connection and deployment. During development, when `SUPABASE_DATABASE_URL` is unset, the app uses the git-ignored `.data/svadba.db` file. Set `SITE_VARIANT=test` to exercise a separate Postgres test schema locally. `npm run dev` skips the test site's password prompt; every build keeps it, so use `npm run test:preview` to check the prompt.

In `/admin`, edits carry a record version so a stale edit prompts the user to reload. A guest's retry uses the same submission key to update the original reply. Use the admin CSV downloads to export records from Supabase.

- **Guests** answer at `/rsvp`. The server validates the answer and stores it in the database. The guest sees „Ďakujeme“ only when the database confirms the row was written. If the database isn't connected, the form says plainly that the answer was not received. On an error it keeps what they typed.
- **You** sign in at `/admin` as `baska` or `misko` (`ADMIN_USERS` in `src/lib/auth.ts`) with the shared `ADMIN_PASSWORD`. Both can be signed in on several devices at once; a stale edit is refused with a prompt to reload:
  - **Prehľad:** guests coming (adults and children), reply rate against the guest list, households still to answer, days to the RSVP deadline, a chart of confirmed guests over time against the number invited, people per side (bride, groom, both), the latest answers, who hasn't replied, potential people on active invitations (a peony card) and not yet invited guests (a separate grey card), both counted apart from everything else, what is still missing on the site, portions for the kitchen, guesthouse interest, and „Na kontrolu“ (counted in „veci“, things to look at): answers without an invitation, answers from different people naming the same guests, someone counted as coming who said no in an answer of their own, or more people than invited.
  - **Odpovede:** „Na potvrdenie“ at the top lists what the names could not settle: answers without a sure invitation (with the likely ones to assign in one tap, any invitation by search, or a new invitation made from the answer and assigned on save; a „nie“ from someone not on the list can be noted with „Nie je na zozname, len na vedomie“), answers naming people from several invitations, and people an invitation doesn't count with („Pridať na pozvánku“ adds their name and a place, „Nepočítať“ leaves them out). Reviews only a person can judge (the same guests in answers from different people, a yes and a no, more people than places) have „Označiť ako vyriešené“; a settled review comes back when any of its answers changes, and the invitation details list it with „Vrátiť na kontrolu“ (one without an invitation, a „nie“ noted „len na vedomie“ or the same guests in answers without one, is in the answer's details). Below it a sortable, searchable table with filters (to review, coming, not coming, diet (a note that says something, by `readDiet`), children, guesthouse, with a message, not matched to an invitation), a detail panel with each guest's diet and where they stand against the invitation („Nepočítať“ / „Počítať“ per person; a person left out is struck through), an answer replaced by a newer one from the same guest („Nahradená novšou“, counted nobody, „Vrátiť“ counts it again), edit, delete, „Pridať odpoveď“ for answers received by phone, and CSV export. The answer form has one row per guest (name, adult or child, diet), added and removed with buttons or Enter.
  - **Pozvaní:** the guest list, one row per household with expected headcount, side, group and contact. The invitation form takes each name in its own field; the number of places follows the names until set by hand, and places beyond the names are free places (a partner, children). Answers are matched to invitations by name, or by hand (see „Matching and counting“ below). A waiting household shows „Možno odpovedal(a)“ when an unmatched answer looks like theirs. Filter by status and side, paste a whole list at once („Vložiť zoznam“: „Novákovci; 4“, „Novákovci - 4“, „Novákovci (4)“, a row copied from a spreadsheet, or „Ján Kováč, Eva Kováčová“ per line; households already on the list are skipped), and send a reminder: a ready message with the RSVP link to copy, or to open as SMS or e-mail, then mark the household as reminded. „Zapísať odpoveď“ in the details logs a phone answer or closes a household that never replied: its names come pre-filled, each with Áno/Nie (and adult/child); the first person coming answers, a child too when only the children come, and it is saved as an answer added by hand, assigned to the invitation. With several answers the details mark the newer and the older ones; „Ponechať túto“ keeps one and sets the others aside („Odložená“), „Vrátiť“ brings a replaced or set-aside one back. **Not yet invited:** a whole invitation can be „Zatiaľ nepozvaní“ (in the form, in „Vložiť zoznam“, or with „Presunúť medzi nepozvaných/aktívne“; stored as `potential`); it sits in its own grey table „Zatiaľ nepozvaní hostia“ under the active ones and its people count nowhere until it is moved to the active ones, which adds them to the invited and expected counts. Only people on active invitations are real guests. On an active invitation, „Možno“ marks a named person as potential and „Z miest bez mena potenciálne“ does the same for places without a name; such an invitation carries a peony „+N potenciálni“ tag. Potential people stay out of every count and breakdown; someone who is not sure is never counted as declined. On „Prehľad“ the „Potenciálni“ card counts only the potential people still open on active invitations, and the „Zatiaľ nepozvaní“ card counts everyone on not yet invited ones (`potentialPeople` and `uninvitedPeople` in `summarize`, both through `openPotential`). Not yet invited guests whose answers all say „nie“ raise nothing, show „Odmietli“ in their table and leave that count. Once an active invitation has an answer, its potential names and places nobody took leave „Potenciálni“ too (and are not counted as declined); only people waiting for „Potvrdiť“ stay. Name matching still uses every name and place, so replies link normally, and then: a potential name on an active invitation counts as soon as their reply names them; someone in a potential place without a name waits in „Na potvrdenie“ until „Potvrdiť“ (their name joins the invitation and the place becomes a sure one); a reply from not yet invited guests waits there too, and its people count only once „Presunúť medzi aktívne“ is pressed. Until then the people waiting are in no count, list for the kitchen or accommodation.
  - **Hostia a kuchyňa:** „Prehľad stravovania“ counts portions of each main course (bežné, vegetariánske, vegánske) for adults and children, and every adjustment with how many and who: allergies and intolerances (with the named allergens), gluten-free, lactose-free, other requests; each line opens the guest list filtered to those people. „Všetci hostia“ lists everyone coming, one row per person, with diet marks (glyph and word on a tint, allergies on peony), filters with counts per diet group (kept in the address as `?strava=`, so the overview's links and back/forward agree), search, and grouping by household, invite group or side with each group's size, children, notes and allergies. Each person's diet can be added, changed or removed right in „Všetci hostia“ and in the kitchen list („Pridať“ or the pencil): the RSVP form's quick choices, free text and a preview of the marks the kitchen will see; only that person's note in the answer changes (an older answer with one household note keeps it for the others), and an answer edited elsewhere meanwhile is refused with a prompt to reload. The kitchen list has one row per person with a note, allergies first, then vegan, vegetarian and the rest, always with the guest's full text. „PDF pre kuchyňu“ opens `/admin/kuchyna`, a one-page A4 report for the caterer (portions, adjustments, everyone with a note; only name, age and diet) saved through the browser's „Uložiť ako PDF“. The marks come from `readDiet` in `src/lib/diet.ts`, a guess from words in the note; the full text decides. It is also the one test for „allergy“ (`looksLikeAllergy`) on every screen and export, and a note that only says there is nothing („nič“, „-“, „žiadne alergie“) counts as no note. „Exportovať“ prints the page or downloads CSV (semicolon-separated for Slovak Excel; the kitchen CSV adds menu, adjustments and allergens) for guests, the kitchen and accommodation.
  - **Ubytovanie:** who sleeps over after the wedding, where (Penzión Hlinné, Zlatník, Iné with a note, or not yet decided) and who pays (we, they themselves, or not decided). Everyone in a household (an invitation, or an answer without one) is on the list automatically once any of its answers that still count says „Záujem o penzión: áno“, the same rule as the guesthouse count on „Prehľad“; „Pridať hostí“ adds anyone coming (single people or whole households, with a place and payer at once) or someone not on the guest list by name. Each row's place and payer save as soon as they change, and a household's heading sets them for everyone in it; the list groups by household or place (collapsed until opened; a search or filter opens what it finds; on phones a collapsed group is just its heading line) or not at all, with filters in the address (`?vyber=`). Removing someone keeps them off the list even if their answer still asks for a room; the couple's decision always wins over a later RSVP change. Decisions are stored per person in the `lodging` table (`src/lib/lodging.ts`, `lodging-store.ts`) with the person's name, so a re-sent or reordered answer keeps each place; decisions about someone who no longer comes are shown in a notice and left out of the counts. The page opens with headline numbers, a place × payer table under one part-of-whole bar, and what is still open (no place, no payer, „Iné“ without a note). Not copied to the Google Sheet. CSV: `/admin/export/ubytovanie`.
- **Matching and counting** (`src/lib/match.ts`, `resolveGuests` in `src/lib/records.ts`): an answer links to an invitation on its own only when one of its names surely is a name or the household on exactly one invitation: the same words in any order, without diacritics and titles („Vzor Cyril“ = „Ing. Cyril Vzor“), a known Slovak nickname with the same surname („Barča“, „Baška“ or „Bára Kováčová“ = „Barbora Kováčová“; the list is `NICKNAMES` in `match.ts`), or the same first name with another form of the surname („Eva Novák“ = „Eva Nováková“; a typo in the surname, „Nosák“, is only a suggestion). A first name typed alone borrows the surname of someone else in the answer („Barča“ with „Peter Kováč“), and never links by itself. Weaker matches never link on their own, because a wrong link would hide a household from „Čakáme“: a shared start or typo with the same surname („Hanna“ ≈ „Hana“), a first name alone, or the surname alone (including „Novákovci“) are offered in „Na potvrdenie“. When an answer's names are on several invitations, it links to the respondent's own one if their name is on exactly one; otherwise it waits in „Na potvrdenie“ as „Z viacerých pozvánok“ (or „Viac pozvánok“ when one name is on several). Each person on a linked answer is then `listed` (a name on the invitation or its household label, nicknames included), on a `slot` (a place the invitation has without a name), or `extra` (beyond its places, or named on another invitation): extras are flagged on the answer and the invitation until added to it or left out with „Nepočítať“ (stored per answer, column `uncounted`). Someone named on another invitation and counted there from an answer of their own is not counted again („ráta sa na pozvánke …“), and is never offered „Pridať na pozvánku“. A newer answer from the same respondent on the same invitation replaces the older one entirely, a „nie“ included („Nahradená novšou“; the row stays; `standing` and `kept_at` in the `answers` table record „Vrátiť“ and „Ponechať túto“; an answer sent after „Vrátiť“ replaces again, an edit doesn't change that). Answers from different people stay separate, and people are counted once per invitation: when two of them name the same person, the newer answer counts; inside one invitation a one-word name („Filip“, „Filipko“) is the same person as the same first name in another answer. A „nie“ conflicts with a „áno“ only when its respondent is among the people counted as coming, so a household that splits (one comes, one doesn't) needs nothing. Reviews marked as settled are kept in the `settled` table with a stamp of the answers they were settled at. Every number, list, chart and CSV reads the same result, so the dashboard and the caterer's export agree.
  - **Obsah webu:** editors for the programme (title, time or „Po obrade“, place, text, drawing and its two tint colours, playlist), „Pár prosieb“, the FAQ, and the deadline and place times. „Uložiť a zverejniť“ rebuilds the guest pages on their next visit.
- **No duplicates:** the browser gives each answer a random key, and the database stores an answer with a key it has already seen only once. A retry after a timeout returns the stored row instead of adding a second one.
- **Local Sheet tests:** the Apps Script `NOTIFY_EMAIL` setting applies only when a local Sheet mirror is active.
- **Security:** the database token, the Sheet secret and the admin password live only in server environment variables. All SQL uses parameters. `ADMIN_PASSWORD` must be at least 12 characters; use a random passphrase. The login cookie is HttpOnly, signed, limited to `/admin` and valid for a week. If a device is lost, „Odhlásiť všetky zariadenia“ at the bottom of „Prehľad“ signs out every other device at once (sessions issued before it stop counting; the cut-off is a row in the `content` table). Changing `ADMIN_PASSWORD` or `ADMIN_SESSION_SECRET` also signs everyone out. Every admin action and the CSV downloads check the session again. Guest text is stored so the Sheet never runs it as a formula, and CSV cells that start like a formula are prefixed. Answers are never written to logs.
- **Limits:** every failed login waits 600 ms, and each address gets 8 tries in 15 minutes, counted in the database (`login_attempts`, keyed by a hash of the address, never the address itself) so all server instances share the count; signing in resets it. RSVPs are limited to ten per address in ten minutes, and an in-memory login brake per address answers before the database; those two counters live in each server instance. There is deliberately no limit across all addresses, which anyone could use to lock you out; a long random password is the defence against guessing from many addresses. The honeypot field quietly drops bot answers.
- **Invitation code:** `/rsvp` opens with a code prompt in front of the page; the form is rendered only after the guest types the shared code printed on the invitation, the server-only `RSVP_CODE` (at least 6 letters or digits; case, spaces, dashes and diacritics don't matter). The right code sets an HttpOnly cookie (`bm_rsvp`, limited to `/rsvp`, SameSite=Lax, 180 days) signed with `ADMIN_SESSION_SECRET` over the current code, so the guest isn't asked again on that device, and the RSVP action refuses any answer without it. Wrong codes are counted per address in the database, like admin logins: 10 tries in 15 minutes, reset by the right code. Without a valid `RSVP_CODE` or `ADMIN_SESSION_SECRET` nobody gets past the prompt, and `npm run deploy` stops when `RSVP_CODE` or `ADMIN_SESSION_SECRET` is missing. Changing the code needs a new deploy and asks everyone for the new code again; anyone who has the invitation (or a photo of it) can answer, so the guest list in `/admin` remains the check on who replied.
- **Headers:** guest pages send a baseline Content Security Policy and HSTS (`next.config.ts`). `/admin` gets a strict per-request policy with a nonce (`src/proxy.ts`); the inline boot script (`src/lib/boot.ts`) is allowed by its hash, computed automatically.
- After the deadline (set in `/admin` → „Obsah webu“ → „Termín a časy“, default `src/content/rsvp.ts`) the form closes and asks guests to get in touch directly.
- The fields (name, attending, number of guests, the name of every guest, diet, message) are a proposal. Each guest after the respondent needs a name; on the guest form the respondent and every adult need a first name and a surname (a child may go by a first name), so answers from one household can be told apart; the Sheet keeps them one per line in „Mená hostí“, the respondent first, and each guest after the respondent is marked adult or child (column „Dospelý / dieťa“, same lines). Change them in `src/lib/rsvp.ts`, `src/components/RsvpForm.tsx`, `src/components/admin/AnswerEditor.tsx`, the `answers` table in `src/lib/db.ts`, a new migration in `supabase/migrations/` (applied to both schemas, see [DEPLOYMENT.md](DEPLOYMENT.md#connect-both-sites-to-supabase)) and the columns in `google-sheet/Code.gs`.

### Try it locally without Google

The database needs nothing: `npm run dev` creates `.data/svadba.db`. `npm run sheet:mock` runs the real `Code.gs` against an in-memory sheet. In `.env.local`:

```
RSVP_SHEET_URL=http://localhost:8790
RSVP_SHEET_SECRET=dev-secret
RSVP_CODE=skuska-2027
ADMIN_PASSWORD=choose-a-local-password
ADMIN_SESSION_SECRET=paste-the-output-of-openssl-rand-base64-48
```

Generate the session secret (at least 32 characters) with `openssl rand -base64 48`.

```bash
RSVP_SHEET_SECRET=dev-secret npm run sheet:mock
```

```bash
npm run dev
```

Plain HTTP to localhost and a local database file are accepted only outside production. The legacy mock forgets everything when stopped; the database file does not. After restarting the mock, press „Synchronizovať“ to copy pending changes.

## Drawings and photos

- `art-manifest.json` lists the 18 drawings used, their source file in `../doodles/whimsical/`, and the inks each needs. `npm run art` regenerates `public/art/` and `src/lib/art.generated.ts`. An entry with `crop` (`box` [x, y, w, h] on the 1080 artboard, optional `clip` polygon) takes one figure out of a larger drawing. Coordinates are copied exactly; rounding breaks the thin outlines.
- `public/gowns.svg` is the palette section's line-up of the bride and five bridesmaids (kept outside `public/art/`, which `npm run art` rebuilds). `npm run fills` regenerates `public/fills/gown-1.png` … `gown-6.png`: each woman's dress as a mask, flood-filled from seed points in `scripts/sync-fills.mjs`. The n-th colour in `src/content/palette.ts` dresses the n-th woman from the left.
- `npm run photos` prepares the two existing portraits with `sips` and the seven JPEGs in `../Photos/gallery/` with `jpegtran` (libjpeg-turbo). It removes location metadata and preserves the new JPEGs at their original resolution. Next.js serves smaller previews and opens the full JPEG only on request.
- `npm run og` renders `scripts/og-image.html` (1200 × 630, the date with the couple and bouquets) to `src/app/opengraph-image.png`, the picture chat apps show when someone shares a link. Next.js adds the `og:image` tags, with the alt text from `src/app/opengraph-image.alt.txt` and absolute URLs from `NEXT_PUBLIC_SITE_URL`. It needs Chrome (or `CHROME=<path>`) and network access for Google Fonts, and refuses to write the file if a font or drawing failed to load. Chat apps cache previews, so after changing it on a link already shared, refresh the link in Facebook's Sharing Debugger.
- **Licence:** no licence terms were found in the illustration pack. Keep the purchase or licence record for web use and modification before publishing.

## Deploy to Vercel

See [DEPLOYMENT.md](DEPLOYMENT.md) for the complete Vercel and Websupport setup.

- `baskamisko.sk` redirects to `www.baskamisko.sk`: project `wedding-site`, the full public invitation and RSVP. The launch switch in `src/content/launch.ts` is off.
- `test.baskamisko.sk`: project `wedding-site-test`, the full invitation behind a browser password prompt (username `test`, server-only `TEST_SITE_PASSWORD`). Admin has its own separate login.
- Both use Vercel's **Production** environment, with `SITE_VARIANT=public` and `SITE_VARIANT=test` respectively. The test variant is fixed into its build and stays protected on every hostname.
- Git pushes don't deploy. Photos and masks aren't in git, so build and upload from this computer, with Node 24.

```bash
npm run deploy:check  # validate all three projects' settings without deploying
npm run deploy        # build and deploy the projects whose code changed (test, public, admin order)
npm run deploy:all    # build and deploy all three from the same pushed commit
npm run deploy:public # update only the public site
npm run deploy:test   # update only the protected full site
npm run deploy:admin  # update only admin.baskamisko.sk
```

Site changes must be committed and pushed before deploying. Assets can be regenerated with `npm run photos`, `npm run fills`, `npm run og` or `npm run icons` when needed; git can't see them, so release with `deploy:all` afterwards. The script checks every selected project before any deploy, selects project/team explicitly, and restores the original local Vercel settings afterwards. The releases are sequential; a later failure doesn't roll back an earlier successful release, and the next `npm run deploy` picks up the ones still behind.

`admin.baskamisko.sk` (`wedding-site-admin`, `ADMIN_ONLY=1`) serves only the admin on the public data and installs as a phone app; see [DEPLOYMENT.md](DEPLOYMENT.md#5-admin-app-at-adminbaskamiskosk).

Set the test project's `SUPABASE_DATABASE_URL` with the `wedding_test_app` role for RSVP and admin testing. The test schema starts with its own data and content defaults.

The public site is launched (`comingSoon` is `false`). To bring back the holding page, set it to `true`, commit, push and run `npm run deploy:public`. The test site stays protected. Content saved through each project's admin refreshes that project's pages without a deploy. Rollback is per project in Vercel → Deployments → Promote to Production.

## Structure

```
src/app/            root layout (fonts, metadata), error pages; (site)/ public page and rsvp/; admin/ (app)/ pages, login, actions, export/ CSV
src/proxy.ts        the strict Content Security Policy for /admin, the test site's password gate and the admin project's admin-only routing; runs on every path, so on the public site too every request, static assets included, passes through it
src/components/     Nav, RouteTimeline (the road), RevealObserver, Tint, Drawing, RsvpForm, admin/, ui/ (shadcn/ui, admin only)
src/lib/            db, postgres + supabase-connection (database), answers + invites (guest data), settled (settled reviews), match (name matching), records (resolving guests, totals, CSV), diet (diet marks and kitchen totals), lodging + lodging-store (accommodation), content + site-content (editable content), sheet and mirror (local sync), rsvp (validation), rsvp-code + rsvp-access (invitation code), auth + session + attempts (admin login), test-site-auth (test password gate), limit, csp, ics, art + mapArt, format, sun
google-sheet/       Code.gs (Apps Script) and SETUP.md
scripts/            sync-art, sync-fills, prepare-photos, check-assets, sheet-mock + sheet-fake, sun-data (+ sun/ samples)
tests/              node --test suites
src/components/sections/  Hero, Programme, Places, Requests, Palette, GoldenHour, Photos, Stay, Faq, RsvpCta, Closing
src/content/        all words and facts, typed
src/styles/         tokens → base → components → sections → motion on every page; rsvp.css on /rsvp, admin.css on /admin
```

The admin is built with Tailwind CSS 4 and shadcn/ui (Radix, style `radix-mira`, see `components.json`). Tailwind runs only inside `src/styles/admin.css`, which only `/admin` loads, so the guest pages never get its reset or utilities. That file maps the shadcn theme variables onto the site palette and reverts the guest site's global element rules on `/admin`. Add components with `npx shadcn@latest add <name>` and swap their icons for `components/admin/Icon.tsx` (Hugeicons, named by meaning; add a glyph to its `icons` map); the agent skill for it is in `.claude/skills/shadcn`. Components import `cn` straight from the `cn` package (`aliases.utils` is `"cn"`), so there is no `lib/utils.ts`. Use built-in variants for colours; the admin adds `destructive-solid` (the final yes of an inline confirm) and `sidebar` (a call to act in the dark sidebar) to `ui/button.tsx`.

Without JavaScript every section is visible. The road between programme landmarks needs JavaScript, and the RSVP form still submits. With reduced motion everything appears in place.
