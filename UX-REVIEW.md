# UX review — guest-facing wedding site

Reviewed 25 Oct 2026 against `DESIGN.md` (locked 24 Oct 2026), on a scratchpad copy of `wedding-site/` served by `next dev --webpack` on port 3011 with the sheet mock on 8790. Pages: `/`, `/rsvp`, the 404 page, `/pripravujeme`; the error pages were reviewed from source. Viewports: 360×740, 390×844, 430×932, 768×1024, 1024×768, 1280×800, 1440×900, 1920×1080, 844×390, plus 720×450 (the 200 % zoom equivalent of 1440×900) and a 20 px root font size at 390×844. Every number below was read from the live DOM (`getBoundingClientRect`, computed styles, WCAG luminance from the real colours). Screenshots live in `planning/ux-review/` (local only, `*.jpg` is gitignored).

Test conditions that limit the findings: the browser pane runs hidden, so CSS entrances stay paused until a frame is forced; layout was therefore audited on `/?static` (every reveal shown) and motion was reviewed from `motion.css`, `MOTION.md` and the boot script. `prefers-reduced-motion` and network throttling cannot be emulated in this pane; the reduced-motion path was verified by code, slow-network behaviour by image attributes, priority hints and a layout-shift observer on a warm cache. The RSVP success path was exercised only against the local mock.

---

## 1. Executive summary

The site is a confident, consistent piece of work: one illustration family, one typographic voice, tokens used almost everywhere, a programme that reads like a road, and an RSVP form that is better than most commercial ones (labels, focus management, idempotent sends, honest success copy). No viewport between 360 and 1920 px overflows horizontally, cumulative layout shift on load is 0, the hero fits one screen on every phone size tested, keyboard order and focus rings are right, and the no-JavaScript and reduced-motion fallbacks are designed in rather than bolted on.

The one serious defect is colour: every coloured band sets white text on sage or peony, which `DESIGN.md` itself forbids („White text is never set on palette colours“). White on sage is 2.75:1 and white on peony 2.21:1, below AA even for large text, and it affects the Stay section, the open FAQ rows, the RSVP band, the footer and the RSVP page footer. For an audience that includes older guests on phones, this is the first thing to fix. The second theme is small type for that same audience: the drawn map's secondary labels render at roughly 11 px on a 390 px phone and its scale at 7 px, the palette meanings drop to 13 px, and body copy is fixed in pixels so a guest's larger default font size is ignored. The third theme is in-page navigation: anchor links land 148 px below the nav because `scroll-padding-top` and `scroll-margin-top` stack, the deep link from „Napísať nám“ hides the step title under the sticky nav, and the phone menu does not close on a tap outside it.

Everything else is polish: a squeezed programme layout between 761 and 900 px, missing non-breaking spaces after Slovak one-letter prepositions, seven repeated „Čas upresníme“ placeholders, a bare 404 page, and a few component sizes under the 44 px target the brief asks for.

Three changes with the biggest impact:

1. Set ink (`--ink`) text on every palette band and keep only the drawings white (Stay, FAQ open rows, RSVP band, Closing). One CSS commit, removes every AA failure on the site.
2. Raise the floor for small type on phones: map secondary labels and scale, palette meanings, footer links, hints; and make body size `rem`-based so user font settings apply.
3. Fix in-page navigation: one offset instead of two, deep links that target the step rather than the field, and a phone menu that closes on an outside tap.

## 2. Scorecard

| # | Dimension | Score | Reasoning |
| --- | --- | --- | --- |
| 1 | Layout and grid | 4 | 1200 px content, shared gutter, no overflow at any width; the programme's 300 px centre column squeezes text to 180 px between 761 and 900 px, and the decorative middle triptych panel costs a full phone screen. |
| 2 | Spacing and rhythm | 4 | `--section-pad` and `--gutter` carry the page; inner gaps are a small set of literal values (6/10/12/14/16/18 px) that are consistent but not tokenised. |
| 3 | Sizing | 3 | Buttons 52 px and inputs 52–60 px are right; text links 33–34 px, chips 40 px, the `.ics` link 29 px and the info button 24 px miss the 44 px bar; map text is far too small on phones. |
| 4 | Typography | 3 | Fraunces/DM Sans pairing and the fluid scale are excellent; no non-breaking spaces after one-letter prepositions, 13 px copy in the palette, body in `px`, and a heading that reads „Sobášv Hlinnom“ to assistive tech. |
| 5 | Colour and contrast | 2 | Black on every palette colour passes (6.6:1 to 11.4:1); white on sage (2.75:1) and peony (2.21:1) fails in four sections, against the design's own rule. |
| 6 | Hierarchy and IA | 4 | When, where, what and how to RSVP are all on the first screen; the FAQ's „Napísať nám“ leads into the full RSVP form, which is the one weak path. |
| 7 | Navigation | 3 | Nav, active underline and menu are solid; anchor offset is doubled (148 px), the `#sprava` deep link lands under the nav, the menu ignores outside taps. |
| 8 | Interaction and states | 4 | Hover, press, focus and disabled states are everywhere and tokenised; the calendar `<details>` menus do not close on Escape or outside click. |
| 9 | Forms (RSVP) | 5 | Labels, grouping, `autocomplete`, numeric keyboard, errors that focus the first problem and clear when answered, double-submit protection with an idempotency key, honest success state. |
| 10 | Motion | 4 | One language, tokenised easings and timings, every hidden state under `html.mo`, a 3 s fallback if hydration fails; a long list of literal durations lives outside the tokens by design. |
| 11 | Imagery and illustration | 4 | SVG drawings with intrinsic size, priority hero image, blur placeholders and `sizes` on photos, good alt text; map labels are drawn too small, captions render as empty strips. |
| 12 | Accessibility (beyond contrast) | 4 | Landmarks, skip link, heading order, labelled SVG map, Escape on the menu; „Sobášv“, and a 404 without nav or a page title. |
| 13 | Responsiveness | 4 | Fluid from 360 to 1920 and at 200 % zoom; the 761–900 px band and the landscape hero (485 px tall in a 322 px viewport) are the rough edges. |
| 14 | Perceived performance | 4 | CLS 0, LCP drawing eager and high priority, drawings cached a day; six font files preloaded, body copy hidden until the CSS entrance runs. |
| 15 | Content and microcopy | 3 | Warm, short, consistent *vy* form; seven identical placeholders in the programme, six placeholder FAQ answers, mixed casing of „Čas upresníme“. |
| 16 | Design-system consistency | 4 | Tokens used for colour, radius and motion; white-on-colour text and a spread of 13/14/14.5/15 px sizes and one-off radii drift from the system. |

## 3. Findings

Severity: P0 blocks a guest or fails WCAG A/AA · P1 significant UX or visual problem · P2 polish · P3 nice to have. „Defect“ or „improvement“ is stated in each entry; taste-only opinions are marked.

### P0

**UX-001 · P0 · Defect — White text on palette colours fails AA in four sections**
- Where: `/` Stay („Cesta domov môže počkať“, lead, „Ráno bez ponáhľania“), FAQ open rows 2 and 3 of every three, RSVP band („Prídete?“ and lead), Closing footer (names, date, five links); the same footer on `/rsvp`. All viewports.
- Evidence: `home-390-stay.jpg`, `home-390-faq-open.jpg`, `home-390-rsvp-band.jpg`, `home-390-closing.jpg`. Measured: white `#ffffff` on sage `#93a17f` = 2.75:1 (h2 38.4 px, lead 17.95 px, links 14 px); white on peony `#d8a0a6` = 2.21:1 (h2 49 px, lead 17.95 px, „Odpoveď doplníme.“ 17 px). Large text needs 3:1, body 4.5:1; nothing here passes. By contrast ink on sage is 6.87:1 and ink on peony 8.54:1.
- Why it matters: WCAG 1.4.3 (AA). `DESIGN.md` → Tokens → Semantic states „White text is never set on palette colours“; the implementation contradicts its own source of truth.
- Proposed fix: in `sections.css` remove `color: var(--white)` from `.stay` (line 209), `.rsvp` (256) and `.close` (264), and remove the `color: var(--white)` rule on `.faq details:nth-child(3n + 2)[open], .faq details:nth-child(3n)[open]` (241); keep the drawings white (`art(..., "white")`) and the white cards. Set `.close { --sweep: var(--butter) }` → keep, it reads fine under ink. Re-check the stay pins: `.stop--morning .stop__pin` white on sage stays as a decorative mark.
- Effort: S.

### P1

**UX-002 · P1 · Defect — Map labels are unreadable on phones**
- Where: `/` Journey map, 360–430 px.
- Evidence: `home-390-map.jpg`. At 360 px the SVG (viewBox 1200 wide) renders text boxes of 12.5 px for „stodola · oslava“, „kostol · obrad“, „nocľah · 4,4 km“, „Hotel Patriot“, „4,5 km“, „11,7 km“ (font ≈ 11 px), 15.5 px for „Penzión Škorpión“ and „Vranov n. T.“, and 8.5 px for the „1 km“ scale (font ≈ 7 px). Town names are 23.5 px.
- Why it matters: older guests on phones are the stated audience; 7–11 px text is below any legibility floor, and the legend below the map repeats only part of it.
- Proposed fix: in `sections.css` → `@media (max-width: 760px)` raise `.map__sub, .map__note` from 34 px to 48–52 px, `.map__town--small` to 54 px, `.map__scale text` to 44 px, and drop the two distance notes (the legend already states 4,5 km and 15,8 km); or render the labels as HTML over the SVG so they stay at `--text-small`. Keep the `aria-label`s, they are already complete.
- Effort: M.

**UX-003 · P1 · Improvement — „Napísať nám“ sends a question into the RSVP form**
- Where: `/` FAQ head, all viewports; `/rsvp#sprava`.
- Evidence: `home-390-faq.jpg`; `Faq.tsx` line 63 links to `/rsvp#sprava`. The message field is step 5 of a form whose steps 1 and 2 are required, so a guest with a parking question must give a name and an attendance answer before „Odoslať odpoveď“ works. `rsvp.contact` is `null`, so no direct contact appears anywhere on the site.
- Why it matters: the FAQ lead says „napíšte nám“ and the button promises a message, but the path delivers an RSVP; a guest who already answered has no way to ask a follow-up (the success screen says „dajte nám, prosím, vedieť“ with no channel).
- Proposed fix: decide a contact channel (see Direction notes); then either show it in the FAQ head and on the thank-you screen, or relabel the button „Opýtať sa pri potvrdení účasti“ so the destination is honest. At minimum point the link at the step, not the field (see UX-009).
- Effort: S (copy) / M (contact channel).

**UX-004 · P1 · Defect — Body copy ignores the guest's font-size setting and drops to 13 px**
- Where: `/` palette meanings (≤ 520 px), `/rsvp` „vy“ tag; sitewide body.
- Evidence: `home-390-palette-dabs.jpg`, `home-360-palette.jpg`. With the root font set to 20 px, `body` stayed at 17 px, `.btn` at 16 px, `.ev__desc` at 16 px; `.dab p` is 13 px under 520 px (14.5 px above), `.party__tag` 13 px, nine other rules sit at 14 px (`sections.css` 104, 123, 198, 270, 299; `rsvp.css` 116, 200).
- Why it matters: WCAG 1.4.4 is met through zoom (720×450 holds up), but older guests more often raise the system font size than zoom, and that setting currently changes only headings and leads. 13 px on a phone is below the design's own „Small 14–15 px“ role.
- Proposed fix: in `tokens.css` set `--text-body: 1.0625rem` (17 px), `--text-small: 0.9375rem` (15 px) and add `--text-caption: 0.875rem` (14 px); replace the literal 13/14/14.5 px sizes with these tokens and delete the 13 px overrides at `sections.css` 178 and `rsvp.css` 116. `.btn` `font: 500 16px/1` → `1rem`.
- Effort: S.

### P2

**UX-005 · P2 · Defect — In-page links land 148 px below the nav**
- Where: `/` every anchor link (hero „Pozrieť program“, nav, footer), all viewports.
- Evidence: `home-390-anchor-offset.jpg`. After „Pozrieť program“ the section top sits at 148 px and the h2 at 156 px; the nav is 68 px. `base.css` sets `html { scroll-padding-top: calc(var(--nav-h) + 12px) }` (80 px) and `section { scroll-margin-top: var(--nav-h) }` (68 px); `AnchorScroll.tsx` adds both (lines 533–535), and native jumps add both too.
- Why it matters: the previous section's tail („Pridať do kalendára“) shows between the nav and the heading, so the arrival looks like a miss rather than a landing.
- Proposed fix: keep one offset. Delete `section { scroll-margin-top }` in `base.css` and let `scroll-padding-top` (80 px) rule; or keep the margin and set `scroll-padding-top: 0`. The programme's own `padding-top: clamp(8px, 2vw, 24px)` then provides the breathing room.
- Effort: S.

**UX-006 · P2 · Defect — The phone menu does not close on a tap outside, and the page is not locked**
- Where: `/`, `/rsvp` under 760 px.
- Evidence: with the panel open, a click at y = 750 left `menu-panel` visible (`openAfterOutsideClick: true`); `main` is neither `inert` nor `aria-hidden`; `body` overflow stays `clip visible`. Escape works and returns focus to „Menu“ (good).
- Why it matters: the panel covers only the top 472 px, so a guest who taps the hero to dismiss it gets nothing; screen readers can still walk the page behind an open menu.
- Proposed fix: in `Nav.tsx` add a `pointerdown` listener on `document` that closes when the target is outside `#menu-panel` and the button; also close on `scroll`. Optional: mark the panel `role="dialog"`-free but set `inert` on `main` while open.
- Effort: S.

**UX-007 · P2 · Defect — Programme text columns collapse to 180 px between 761 and 900 px**
- Where: `/` Programme at 768×1024 (any width 761–900).
- Evidence: `home-768-programme.jpg`, `home-768-programme-playlist.jpg`. `.ev` grid is `180px 300px 180px`; h3 „Prípitok v záhrade“ wraps to two lines, descriptions run 3–4 short lines, the playlist card narrows to 180 px.
- Why it matters: tablets in portrait are a real share of family devices; this is the one width where the composition looks cramped.
- Proposed fix: in `sections.css` either move the phone programme breakpoint from 760 to 900 px (match the triptych, palette and FAQ breakpoints) or make the centre column `clamp(200px, 30vw, 300px)` and the disc `clamp(150px, 21vw, 260px)`.
- Effort: S.

**UX-008 · P2 · Defect — No non-breaking spaces after one-letter prepositions**
- Where: all copy; observed on `/` programme lead at 390 px („z kostola v / Hlinnom“) and on the RSVP thank-you („nech vás 29. / máj nezaskočí“).
- Evidence: `home-390-programme.jpg`, `rsvp-390-sent.jpg`. `grep` finds 151 one-letter prepositions in `src/content` and the section components and one ` ` in the whole tree.
- Why it matters: Slovak typography keeps *v, k, s, z, a, o, u* with the next word and keeps day and month together; orphaned prepositions read as mistakes on an invitation.
- Proposed fix: a small `nbsp()` helper in `src/lib/format.ts` applied where content is rendered (`Programme`, `Requests`, `Hero`, `Journey`, `Faq`, `RsvpForm`), or a build-time pass over `src/content/*.ts`; use ` ` after `/\b[vkszaoui]\s/i` and inside „29. máj“ / „29. 05. 2027“.
- Effort: M.

**UX-009 · P2 · Defect — Deep link `/rsvp#sprava` hides the step title under the nav**
- Where: `/rsvp#sprava` (from the FAQ button and from the hero on `/rsvp`), 1440×900 and phones.
- Evidence: after landing, the textarea top is at 80 px and its label „Chcete nám niečo odkázať?“ at 4 px, behind the 68 px sticky nav.
- Why it matters: the guest arrives at an unlabeled box.
- Proposed fix: give the step `<li>` an id (`id="odkaz"`) and link to it, or add `scroll-margin-top: calc(var(--nav-h) + 72px)` to `#sprava` in `rsvp.css`.
- Effort: S.

**UX-010 · P2 · Defect — Apricot current-section underline is 2.73:1 on white**
- Where: `/` nav (≥ 761 px), all desktop viewports.
- Evidence: `--accent-underline: var(--apricot)` = `#d98962` on white, 2.73:1 (3 px bar, `sections.css` 10 and `motion.css` nav bar); the same apricot marks invalid fields (`rsvp.css` 194–195) at 2.44:1 on ivory, there backed by text.
- Why it matters: WCAG 1.4.11 asks 3:1 for state indicators; the active state is the only cue of where the guest is.
- Proposed fix: keep apricot as the hover sweep but use `--ink` (or a 4 px bar) for `[aria-current]`, or derive a deeper apricot token for indicators (`#C46F43` is 4.0:1 on white).
- Effort: S.

**UX-011 · P2 · Defect — Several controls fall below the 44 px target**
- Where: `/` footer links (33 px tall, 14 px type, 8 px row gap), `.link` anchors in the map legend and stay cards (33–34 px), „Outlook a iné kalendáre (.ics)“ (188×29 px), the nav mark (66×33 px); `/rsvp` diet chips (40 px), the „i“ info button (24×24 px).
- Evidence: audit at 390/360/1440 (`small` list), `rsvp-390-steps-3-4.jpg`. All pass WCAG 2.5.8 (24 px) and are spaced, so this is the brief's 44 px bar, not a WCAG failure. The palette dab buttons report 17–22 px but their `::after` covers the whole dab, so they are fine.
- Why it matters: thumbs and older hands.
- Proposed fix: `.link { padding: 10px 0 }` (components.css 47) gives 45 px; `.chip` and `.kidpick__opt` `min-height: 44px` under `(hover: none)`; `.cal__other { padding: 10px 0 }`; `.infotip__btn` 32 px with a 44 px hit area via `::before`.
- Effort: S.

**UX-012 · P2 · Improvement — Seven „Čas upresníme“ placeholders in a row**
- Where: `/` Programme, all viewports.
- Evidence: `home-390-programme-2.jpg`: every event shows „Čas upresníme“ or „Po obrade“ in grey; the lead already says „Časy doplníme, len čo budú isté.“
- Why it matters: the repetition is the loudest line of the section and signals „unfinished“ seven times.
- Proposed fix: in `Programme.tsx` render the pending time only when at least one event has a time (or only on the first event), and keep the lead sentence as the single disclaimer. Content stays `null`, nothing is invented.
- Effort: S.

**UX-013 · P2 · Improvement — Place details are one dot-separated string that wraps badly**
- Where: `/` Places panels, 360–1024 px.
- Evidence: `home-390-places-church.jpg`, `home-1024-places.jpg`: „Kostol Najsvätejšieho Srdca Ježišovho · Hlinné 8, 094 35 Hlinné · Čas upresníme“ breaks after „Ježišovho ·“ and leaves „Hlinné · Čas upresníme“ on the next line.
- Why it matters: name, address and time are three facts; one string hides the structure and the „·“ lands at line ends.
- Proposed fix: in `Places.tsx` → `details()` return three lines (`<span>` with `display:block` or a `<dl>`), name first, address second, time third; drop the „Čas upresníme“ line while `time` is `null` (UX-012).
- Effort: S.

**UX-014 · P2 · Defect — „Sobáš<br/>v Hlinnom“ reads as „Sobášv Hlinnom“**
- Where: `/` Places panel headings.
- Evidence: accessibility tree lists `H3 Sobášv Hlinnom` and `H3 Oslavav Zlatníku` (`Places.tsx` 484–488).
- Why it matters: screen readers and search snippets concatenate text around `<br>`.
- Proposed fix: `{place.title[0]}{" "}<br />{place.title[1]}` or wrap each line in a `<span style="display:block">`.
- Effort: S.

**UX-015 · P2 · Improvement — The 404 and error pages leave the site's world**
- Where: `/<anything>`, `error.tsx`.
- Evidence: 404 at 1440 shows an h1, one line and a button on white, no nav, no drawing, document title still „Barbora & Michal · 29. 05. 2027“; `not-found.tsx` and `error.tsx` use inline `style` props for layout and `global-error.tsx` carries its own colours.
- Why it matters: a mistyped link from a message is the most likely way an older guest meets this page; it should look like the invitation and say where to go.
- Proposed fix: render `Nav` (the `(site)` layout) around `not-found.tsx`, add a `metadata.title` („Stránka sa nenašla“), one tinted drawing (`ranunculus-bouquet` on linen/butter as on the RSVP „no“ tile) and the same „Späť na pozvánku“ button; move the inline styles to a `.oops` block in `sections.css`. `global-error.tsx` must stay self-contained.
- Effort: S.

**UX-016 · P2 · Improvement — The decorative middle panel costs a full phone screen**
- Where: `/` Places, ≤ 900 px.
- Evidence: `home-390-places-mid-venue.jpg`: the apricot panel with the cropped `couple-kiss` is ~480 px tall between the two information panels at 390 px.
- Why it matters: on a phone the triptych becomes a stack and the middle panel carries no information; guests scroll through it to reach „Oslava v Zlatníku“.
- Proposed fix: under 900 px either hide `.panel--mid` or shrink it to a 160 px band with the drawing cropped by the band's bottom edge (the design's own „oversized and cropped“ grammar). Taste-adjacent; see Direction notes.
- Effort: S.

**UX-017 · P2 · Defect — Calendar menus do not close on Escape or outside click**
- Where: `/` Milestone, `/rsvp` thank-you, `/pripravujeme`.
- Evidence: with `.cal` open, Escape → still open; click away → still open. On `/pripravujeme` at 390×844 the open menu extends 24 px past the viewport (bottom 868 of 844) because it floats over the page.
- Why it matters: the brief asks for both behaviours; on the coming-soon page the floating menu is the only overlay and has no dismiss affordance except the toggle.
- Proposed fix: a small client wrapper around `<details className="cal">` that closes on `keydown` Escape and on `pointerdown` outside; keep the native `<details>` so it still works without JavaScript. On `/pripravujeme` add `scroll-margin-bottom` or let it open upward when the drop would cross the fold.
- Effort: S.

**UX-018 · P2 · Improvement — Six FAQ answers say „Odpoveď doplníme.“**
- Where: `/` FAQ.
- Evidence: `content/faq.ts` has `answer: null` for all six; the open row shows the placeholder in white on peony/sage (UX-001).
- Why it matters: an accordion of six questions that all open to nothing teaches the guest to stop opening things.
- Proposed fix: content decision (Direction notes). Until answers exist, hide questions with `answer === null` or show the FAQ head only.
- Effort: S (code) / couple's time (content).

### P3

**UX-019 · P3 · Improvement — Hero „where“ line and separators**
- Where: `/` hero, 360–430 px. Evidence: `home-390-hero.jpg`: „sobota · Kostol Najsvätejšieho Srdca / Ježišovho v Hlinnom · Stodola Zlatník“. The middle dots separate three facts but the church name wraps across the dot. Fix: three short lines on phones (`display:block` spans) or „sobota · Hlinné · Zlatník“ in the hero with the full church name left to the Places panel (`site.where` is already a separate string). Effort: S. Taste-adjacent.

**UX-020 · P3 · Improvement — „Žiaľ, tentoraz / nie“ and other balanced wraps**
- Where: `/rsvp` tiles at 360–430 px. Evidence: `rsvp-390-errors-tiles.jpg`. Fix: `.tile__title { text-wrap: balance }` in `rsvp.css` 80, plus the nbsp from UX-008. Effort: S.

**UX-021 · P3 · Improvement — Footer links and captions at 14 px**
- Where: `/` Closing links (14 px), Photos captions (14 px), Places footers (14 px), `.ask__when` (14 px). Evidence: audit `tinyText`/CSS. Fix: covered by the `--text-caption` token in UX-004; the footer links deserve `--text-small` (15 px) and 10 px vertical padding. Effort: S.

**UX-022 · P3 · Improvement — Empty caption strips under the photos**
- Where: `/` Photos. Evidence: `home-390-photos.jpg`: each Instax card has a 64–96 px white strip because `caption` is `null` for all three photos. Fix: write three short captions (Direction notes) or reduce `min-height` to the Instax proportion only when a caption exists. Effort: S.

**UX-023 · P3 · Improvement — Font and casing consistency of the placeholders**
- Where: `/` Places („Čas upresníme“), map legend („Obrad · čas upresníme“), programme lead („Časy doplníme“), Stay empty state. Fix: one phrase, one casing, from one helper in `src/lib/format.ts`. Effort: S.

**UX-024 · P3 · Improvement — Six font files preloaded**
- Where: every page. Evidence: console warns that six `woff2` preloads (Fraunces normal/italic, DM Sans, each latin + latin-ext) were not used within a few seconds of load; `next/font` preloads every subset and style declared. Fix: in `layout.tsx` drop `style: ["normal", "italic"]` on Fraunces in favour of a separate `Fraunces({ style: "italic", weight: "300" })` loaded only where the ampersand and kickers appear, or set `preload: false` on the italic face. Effort: S.

**UX-025 · P3 · Improvement — Landscape phones see half a hero**
- Where: 844×390. Evidence: `home-844x390-hero.jpg`; hero height 485 px in a 322 px viewport, buttons at 513 px. Fix: a `@media (max-height: 500px)` rule that drops the blooms, caps `.hero__art` at `28svh` and reduces the h1 to `clamp(2.4rem, 8vw, 3.5rem)`. Effort: S.

**UX-026 · P3 · Improvement — One-off radii and the footer rule**
- Where: `rsvp.css` (12 px bubble, 14/4 px inputs, 10 px, 8 px), `sections.css` (6 px photo card, 2 px frame, 22 px, 16 px), `base.css` (4 px focus). The footer's `border-top: 2px solid var(--ink)` is the only hard rule on the page (DESIGN.md: no borders on components; sections are not named). Fix: add `--radius-sm: 12px` and `--radius-xs: 4px` tokens and use them; keep the Instax 6/2 px as a named exception in `DESIGN.md`; decide whether the footer rule stays (taste). Effort: S.

**UX-027 · P3 · Improvement — Back button and section history**
- Where: `/` anchors. Evidence: `AnchorScroll.tsx` uses `history.replaceState`, so in-page jumps add no history entries; Back leaves the site. For a link opened from a messaging app this is arguably right (one Back returns to the chat). Open question rather than a defect; see Direction notes. Effort: S either way.

**UX-028 · P3 · Improvement — Step titles are not headings**
- Where: `/rsvp`. Evidence: the accessibility tree has only `H1 Prídete?` and the footer `H2`; the five step titles are `<label>`/`<legend>`. Fix: keep the labels, and add `aria-describedby` from the form to a visually hidden list, or wrap each `.step__title` in an `<h2>` that contains the label (allowed, keeps the `for` binding). Effort: S.

**UX-029 · P3 · Improvement — Sections without a nav entry drop the underline**
- Where: `/` while „Pár prosieb“, the map, the RSVP band or the photos are centred. Evidence: `aria-current` is unset and `data-bar` removed there (Nav.tsx observes `main section[id]`). Fix: map `prosby` and `mapa` to „Miesta“, `rsvp` and `fotky` to the nearest link in `sections`, so the bar never vanishes mid-page. Effort: S.

## 4. Fix plan

Each group is one commit; dependencies noted.

**Phase 1 — P0 and quick wins**
1. *Ink on colour bands* — UX-001. `sections.css` only. No dependencies.
2. *Type tokens and sizes* — UX-004, UX-021. `tokens.css`, `sections.css`, `rsvp.css`, `components.css`. Do before UX-002 so the map labels can reuse the tokens.
3. *Map labels on phones* — UX-002. `sections.css` map media query, optionally `Journey.tsx` to drop the distance notes.
4. *Navigation offsets and deep links* — UX-005, UX-009, UX-029. `base.css`, `rsvp.css`, `Nav.tsx`, `Faq.tsx`.
5. *Menu dismissal* — UX-006, UX-017. `Nav.tsx`, a new `CalendarMenu` client wrapper.

**Phase 2 — P1 and remaining P2**
6. *Contact path* — UX-003, UX-018. Needs the couple's decision on a contact channel and FAQ answers; code part is `Faq.tsx`, `content/rsvp.ts`, `RsvpForm.tsx` thank-you copy.
7. *Programme and places layout* — UX-007, UX-013, UX-014, UX-012, UX-016. `sections.css`, `Programme.tsx`, `Places.tsx`. UX-012 and UX-013 share the placeholder helper from UX-023.
8. *Slovak typography* — UX-008, UX-020, UX-023. `src/lib/format.ts` helper first, then the components. Independent of the rest.
9. *Current-section indicator* — UX-010. `tokens.css` (new indicator token) and `sections.css`.
10. *Targets* — UX-011. `components.css`, `rsvp.css`, `sections.css`.
11. *Not-found and error pages* — UX-015. `not-found.tsx`, `error.tsx`, `sections.css`.

**Phase 3 — polish**
12. *Hero edges* — UX-019, UX-025. `sections.css` hero rules.
13. *Captions and photos* — UX-022 (content from the couple).
14. *Fonts* — UX-024. `layout.tsx`.
15. *Tokens for radii, footer rule* — UX-026, plus a `DESIGN.md` line naming the exceptions.
16. *Form headings, history* — UX-027, UX-028 after the decisions below.

After each phase: re-run the contrast and target measurements on `/?static` at 390 and 1440, and the RSVP flow against the mock.

## 5. Strengths to keep

- Black ink on every palette colour (6.6:1 to 11.4:1) and `--ink-soft` only on white and ivory (8.9:1 and 7.9:1): the colour system is correct wherever it is followed.
- Zero horizontal overflow from 360 to 1920 px and at 720×450; the hero fits the first screen at 360×740, 390×844, 430×932, 768×1024, 1024×768, 1280×800, 1440×900 and 1920×1080, including with a 20 px root font.
- Cumulative layout shift 0 on load at 390 and 1440; the hero drawing is `loading="eager"` with `fetchpriority="high"`, every drawing has an intrinsic 1080×1080 size, photos have blur placeholders and correct `sizes`.
- Motion: one vocabulary, tokenised easings and durations, every hidden state scoped to `html.mo`, reduced motion zeroes the rest, `?static` and no-JavaScript show everything, the boot script drops the gate after 3 s if hydration never comes. Scroll-driven road, car and drift live in `@supports` blocks.
- Keyboard: skip link appears on first Tab, 3 px ink focus ring everywhere (including SVG map landmarks via `.map__hit`), logical order, Escape closes the menu and returns focus.
- Landmarks and names: `nav` labelled, `main`, `footer`, labelled sections, a `role="group"` map with a complete `aria-label` and a hidden `figcaption`, „(otvorí sa v novom okne)“ on every external link.
- The RSVP form: every field labelled and described, `autocomplete="name"`, numeric keyboard on the count, errors announced (`role="alert"`), focus moved to the first invalid field, typed values kept across attempts, the send button disabled with „Odosielam…“ and an idempotency key, the success heading focused, success never claimed without the server. The names list that remembers removed guests is a thoughtful touch.
- Copy voice: short, warm, *vy* form, honest placeholders rather than invented facts.
- Nav underline that slides between links, hover inversions, press scale and the „nod“ on chosen tiles: the interaction layer is consistent and never decorative for its own sake.

## 6. Direction notes and open questions

These need a decision from the couple rather than a fix.

1. **White drawings versus white text.** The design wants white drawings on the colour bands; it never wanted white text, and the bands look as warm with ink text (the stay cards already prove it). Confirm that ink on sage/peony is acceptable for headings before Phase 1, since it changes the look of four sections.
2. **A contact channel.** `rsvp.contact` is empty, so „napíšte nám“, the FAQ button and the thank-you screen all end in the RSVP form. A phone number, an e-mail or a note „napíšte Barbore na WhatsApp“ would resolve UX-003 and UX-018 at once; it is also personal data the couple must be happy to publish on a non-indexed but shareable page.
3. **FAQ answers and times.** Six questions with no answers and seven events with no time make the page feel provisional. Decide whether to launch with the FAQ hidden until answered, and whether the programme shows pending times at all before the first confirmed time.
4. **The middle triptych panel on phones.** The apricot kiss panel is the strongest visual on desktop; on phones it is a screen of colour between two facts. Keep, shrink or drop under 900 px is a taste decision (UX-016).
5. **Photo captions.** Three Instax cards with empty strips read as unfinished; three five-word captions or a single caption line under the row would finish them (UX-022).
6. **Back-button behaviour.** In-page jumps do not create history (Back leaves the site). For guests arriving from a chat this is defensible; for guests who browse from the nav it is surprising. Pick one and note it in `DESIGN.md`.
7. **Date format.** „29. 05. 2027“ appears on the hero, footer and invitation card, „29. mája“ in the RSVP question and thank-you, and `formatDayMonth` will print „30. apríla“ for the deadline. All are correct Slovak; decide whether the leading-zero form is the invitation's look (it is also the form on the printed invitation if one exists) and keep the spoken form for sentences.
8. **Confetti rule and the dress-code stance** are marked as drafts in `content/requests.ts` and `content/palette.ts`; they read well, but they are the only two lines that tell guests what to do, so they deserve a final yes.
