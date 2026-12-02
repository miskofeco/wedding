# Invites → answers: admin review

Review of how `/admin` links RSVP answers to invitations, counts people, and lets the couple settle every outcome. Tested on 2 Dec 2026 at `972f308`. All names below are invented test data.

## How it was tested

| Layer | What ran | Result |
| --- | --- | --- |
| Existing suite | `npm test` | 146/146 pass |
| Pure logic | 44 invite→answer scenarios through `resolveGuests` and `summarize` (`src/lib/records.ts`) | 31 behave as a couple would expect; 13 don't |
| Admin actions | 15 flows through the real server actions (`src/app/admin/actions.ts`) on a throwaway libSQL file | 13 work; 2 actions don't exist |
| Browser | `next dev` on a scratch database with 14 invitations and 17 answers, at desktop and 375 px width; one click on each main control | findings below seen on screen |

Labels: **ran** = observed in a run; **read** = from the code only; **no control** = looked for a button or action and found none.

**Status (3 Dec 2026):** findings 1–13 are fixed in `wedding-site/` (logic in `resolveGuests`, `src/lib/records.ts`; controls in `src/components/admin/`). Each finding below ends with what changed. The seed's scenarios are a test in `tests/records.test.ts` („the review's seed“). The new columns and table need [the answer-outcomes migration](../wedding-site/supabase/migrations/20261203090000_answer_outcomes.sql) on both Postgres schemas before deploy; Postgres and the Sheet mirror were again not run.

## What works (ran)

- **Linking.** Exact names, reversed order, no diacritics, titles, known nicknames („Janka“, „Peťo“), a one-word name borrowing a companion's surname („Barča“ + „Peter Kováč“), and a household named after its guest all link on their own. Typos, surname-only and first-name-only never link on their own; they become suggestions.
- **Fit against the invitation.** Partial yes (1 of 2), a child on a free place, a +1 flagged „Navyše“, „over“.
- **Every fix the UI offers saves correctly and clears its card:** Priradiť (1 tap), Zrušiť priradenie, Iná pozvánka (search picker), Nová pozvánka from an answer (names and household pre-filled, choose a side, „Vytvoriť a priradiť“: 2 taps), Pridať na pozvánku (raises the places), Potvrdiť a potential place, Presunúť medzi aktívne/potenciálne, a phone „nie“ through Pridať odpoveď (5 steps plus typing the name).
- **Safety.** Deleting an invitation unlinks its hand-linked answers. Editing a name-linked answer keeps it name-linked. Edits on a stale version are refused with „Medzitým to niekto upravil…“. Assigning to an invitation deleted meanwhile is refused. The 20-name cap holds.
- **Navigation and totals.** The review deep links (`?filter=kontrola`, `pozvani?id=`) open the right filter and drawer. The dashboard, „Hostia a kuchyňa“ and the guest CSV agree (21 each), so any error below reaches the caterer consistently.
- **Phone width.** „Na potvrdenie“ cards stack and stay usable at 375 px (looked at, not measured).

## Findings

### P1: the head count goes wrong after a correction

**1. A newer answer from the same person doesn't replace the older one** (ran). `RsvpForm.tsx` makes a new submission key after „sent“ (read), so a correction always arrives as a second answer. The code only removes duplicate *people*; nobody is ever taken out.
- „Zmenení“: Klára answers yes for 2, later „nie“. Both are still counted and the invitation shows „Prídu 2 z 2“.
- „Opakovaní“: Lenka answers yes for 3, later yes for 2 with „Rudo nakoniec nepríde.“ Rudo is still counted. The copy says this is intended: „kto je len v staršej, ráta sa tiež“.
- On the seed, the dashboard and the caterer CSV say **21; the correct total is 17**.
- **Suggestion.** When the newer answer has the *same respondent* (same `personKey`) on the same invitation, it replaces the older one entirely, „nie“ included. Keep the old row with a „Nahradená novšou“ badge, leave it out of counts, and offer „Vrátiť“. Answers from different people stay separate (see 4).
- **Fixed.** As suggested (same person by `samePerson`, so a one-word respondent matches too). „Vrátiť“ stores `standing = 'keep'` with its own time (`kept_at`); an answer the guest sends after that replaces it again, and an edit of the kept answer doesn't undo that. Klára now counts 0, Lenka's household 2 (Rudo out).

**2. One-word names (usually children) are counted twice across answers** (ran). `personKey("Filip")` is empty, so a one-word name never merges.
- „Filip“ is in both of Lenka's answers. He is counted twice, and the older answer flags him „Filip (navyše)“ with „Pridať na pozvánku“.
- **Pressing that button** (ran) adds a second „Filip“ to the invitation, raises it to 4 places and clears the flag. The double count stays and nothing flags it any more.
- **Suggestion.** Inside one invitation, merge one-word names across answers by `firstKey`; fix 1 removes most cases anyway. Never offer „Pridať na pozvánku“ for a name the invitation's other answer already counts. The RSVP form says „Napíšte meno a priezvisko“ but accepts one word: require two words, or pre-fill the respondent's surname.
- **Fixed.** One-word names merge inside one invitation by `firstKey` („Filip“ = „Filipko“ = „Filip Malý“), never across households; the merge raises „Opakovaná odpoveď“ so the couple sees it, and the merged name is counted once, so it is never offered as extra. The guest form now **requires a first name and a surname for the respondent and every adult**; a child may stay one word. /admin keeps accepting one word (older answers, phone notes).

**3. A person on two invitations is counted on both** (ran).
- Ema answers for herself on „Iná Ema“, and Jana's answer also lists her. Jana's answer is first `ambiguous`; after it is assigned to „Novákovci“, Ema is counted on both invitations: 3 guests instead of 2.
- It is flagged only as „Navyše“, and „Pridať na pozvánku“ would put her on both invitations.
- **Suggestion.** An `alsoOn` person whose own invitation already counts them is not counted again; show „ráta sa na pozvánke Iná Ema“.
- **Fixed.** Dropped as `elsewhere` when counted on their own invitation (not while it is potential, or they would count nowhere); the answer shows „ráta sa na pozvánke Iná Ema“. „Pridať na pozvánku“ is no longer offered for anyone named on another invitation.

### P2: outcomes the admin can't close without breaking something

**Review kinds × what the couple decides.** Taps are counted after opening „Odpovede“; cells marked „read“ are estimates from the code, the rest were clicked or run.

| Review | Accept | Refuse | It's correct as is |
| --- | --- | --- | --- |
| Bez pozvánky | Priradiť (1) or Nová pozvánka (2) | Vymazať the answer (read: open, Vymazať, confirm) | **no control**: an uninvited „nie“ can only be assigned or deleted |
| Viac pozvánok | Priradiť (1) | n/a | n/a |
| Opakovaná odpoveď | delete the older answer (read: 3) | n/a | **no control** |
| Áno aj nie | delete the wrong answer (read: 3) | n/a | **no control**: a real split forces deleting a correct answer |
| Viac ľudí | Upraviť the invitation's places (read: ~3) | edit the guest's answer | **no control** |
| Navyše | Pridať na pozvánku (1) | **no control**: only rewrite the guest's answer | n/a |
| Potenciálna pozvánka, yes | Presunúť medzi aktívne (1) | delete the invitation, then the answer, which turned „Bez pozvánky“ (6+) | n/a |
| Potenciálna pozvánka, no | n/a | **no good control**: Presunúť adds them to „pozvaní“ | **no control** |
| Potenciálne miesto | Potvrdiť (1) | **no control**: only rewrite the guest's answer | n/a |

**4. No „Je to v poriadku“, and a legitimate split is reported as a conflict** (ran).
- „Rozdelení“: Ida says yes; Jozef says „Ja mám v ten deň službu.“ The counts are already right (1 of 2), but the card says „nesprávnu zmažte“.
- **Suggestion.** Don't raise `conflict` when each answer is a different person answering only for themselves. Add „Označiť ako vyriešené“ for `duplicate`, `conflict` and `over`, stored per review key and cleared automatically when those answers change.
- **Fixed.** A „nie“ now conflicts only when its respondent is among the people counted as coming on that invitation (slightly broader than suggested: a „yes“ may bring others, as long as it doesn't count the person who said no). „Označiť ako vyriešené“ stores the review key with a stamp of its answers' versions in a new `settled` table; any edit or new answer changes the stamp and the review is back. The invitation drawer lists settled ones with „Vrátiť na kontrolu“.

**5. No way to refuse a person** (no control). A +1 or an extra is counted by default. A potential +1 offers only „Potvrdiť“. Refusing means rewriting the guest's own answer.
- **Suggestion.** A per-person „Nepočítať“ (an `excluded` list on the answer), reversible and shown struck through, on the „Navyše“ and „Potenciálne miesto“ cards and in the answer drawer.
- **Fixed.** As suggested, plus in the invitation drawer's „Kto príde“. The list (column `uncounted`) is set only by /admin, so a guest's retry or an admin edit keeps it.

**6. A „nie“ on a potential invitation has no good exit** (ran).
- „Vzdialení“: the card offers only „Presunúť medzi aktívne“. That adds Rita to „pozvaní“ and creates a declined household.
- Deleting the invitation instead turns the answer into „Bez pozvánky“, so the card doesn't go away.
- The card also uses the yes-case sentence („nikto z nej sa nezaráta“) for a „nie“.
- **Suggestion.** When every answer to a potential invitation is „nie“, don't raise `potentialInvite`. Show the invitation in the potential table as „Odmietli“ and leave it out of „Potenciálni“.
- **Fixed.** As suggested; since potential invitations became „Zatiaľ nepozvaní“ on main, it leaves that card and the section's head count, and the CSV says „Zatiaľ nepozvaní, odmietli“. The card's copy now speaks only of „áno“, the one case that still raises it.

**7. A „nie“ from someone not on the list** (ran). „Neznámy Odmietajúci“ offers Priradiť or Nová pozvánka. Making an invitation just to clear the card adds them to „pozvaní“.
- **Suggestion.** For an unlinked „nie“, add a dismiss: „Nie je na zozname, len na vedomie“.
- **Fixed.** Stored like a settled review (keyed on the answer); it also leaves the „Bez pozvánky“ filter and the dashboard's unlinked line. Only for a „nie“: an unlinked „áno“ still has to be linked.

**8. Potential people stay potential after the household has answered** (ran).
- „Partnerka“: Eva answers alone. Her partner Tom Možný stays in „Potenciálni“ for good; the dashboard shows „2 na aktívnych“.
- The same happens with an unused potential +1, and after a „nie“.
- **Suggestion.** Once an active invitation has an answer, its unrealised potential names and places leave `potentialPeople`.
- **Fixed.** `openPotential` in `records.ts` is the one rule for the dashboard, the „+N“ tags and the CSV. People actually waiting for „Potvrdiť“ in a potential place stay potential.

**9. Wrong message when one answer spans two invitations** (ran). An answer naming people from two invitations is reported as `ambiguous`: „Rovnaké meno je na viacerých pozvánkach.“ It isn't the same name.
- **Suggestion.** Give it its own kind, „V odpovedi sú ľudia z viacerých pozvánok“. Assign the answer to the respondent's invitation and treat the others as `alsoOn` (with fix 3).
- **Fixed.** When the respondent's own name is on exactly one of the invitations, the answer links there by name; the others are `alsoOn` (fix 3). Otherwise it raises the new `spans` review („Z viacerých pozvánok“, with the suggested copy); `ambiguous` stays for one name on several invitations.

### P3: convenience and copy

10. **No quick way to close a non-reply or log a phone answer from the guest list** (ran). After the deadline, the only route is Odpovede → Pridať odpoveď → Nie → type the name → pick from a plain list of every invitation → save. Suggest „Zapísať odpoveď“ in the invitation drawer, pre-filled with its names and an Áno/Nie per person. **Fixed** as suggested (plus adult/child, „Všetci áno“ / „Nikto nepríde“ and a note); saved as an answer added by hand, assigned to the invitation.
11. **The invitation drawer doesn't say which answer is newer** (ran). „Zmenení“ lists both as „pred 2 min“, with no action in the drawer. Suggest „novšia/staršia“ labels and „Ponechať túto“. **Fixed:** both, plus „Nahradená novšou“ / „Odložená“ badges and „Vrátiť“ on a set-aside answer.
12. **The numbers don't line up** (seen on screen):
    - The „Na potvrdenie 12“ card, the „Na kontrolu 14“ chip and the Odpovede nav badge 17 count different things side by side.
    - „1 nepríde“ shows while four answers say „nie“.
    - „Spoloční 2 z 1“ appears where a +1 exceeds the places.

    Suggest one unit per label: „12 vecí na kontrolu“, „14 odpovedí“, „1 domácnosť nepríde · 4 odpovede nie“.

    **Fixed:** review counts read „N vecí“ (card, dashboard, Odpovede heading); the heading says „N domácností nepríde · M odpovedí „nie““ when they differ; nav badges tell screen readers their unit (the phone tab bar said „nových“); a +1 beyond the places reads „2 (1 navyše)“ in the chart, the cards and the drawer. Left as is: the „Na kontrolu“ filter chip counts answers, like every other chip in that row.
13. **Grammar** (ran). `src/app/admin/(app)/page.tsx:347` renders „4 odpovede nie sú priradených k pozvánke“. The adjective should follow the count: „priradená / priradené / priradených“. **Fixed.**

## Structural option (bigger; your call)

Most P1 and P2 items come from one shared `RSVP_CODE` plus free-text names. Two changes remove most of the guessing:

- **Yes or no per person** in the RSVP form: each name answers Áno or Nie, so a parent can say Nie while the children come. This removes split-household conflicts and notes like „Rudo nepríde“.
- **Personal invitation links**: a token per invitation, printed as a QR code. Linking becomes exact, the guest sees their names pre-filled and **edits** their answer instead of sending a second one. Matching by name stays as the fallback for the shared code.

## Not covered

- Postgres (`npm run test:postgres`) and the Google Sheet mirror were not run; everything ran on libSQL.
- In the browser, „Vložiť zoznam“, „Pripomenúť“ and the invite editor's potential toggles were seen but not exercised. `parseBulk` and the potential flags are covered by the existing tests.
- Two admin sign-outs happened during testing, each right after the test browser changed its viewport. The same action repeated in a steady session kept the sign-in, so this is not reported as an app bug.
