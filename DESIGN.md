# DESIGN.md — Svadba 29. 05. 2027

Locked on 24 Oct 2026 from prototype v7 (`planning/prototype/index.html`). The Next.js app in `wedding-site/` implements this file. Change a decision here first, then in code. Product truth lives in `PRODUCT.md`; history of how we got here lives in `planning/PHASE-1-PROPOSAL.md`.

## Concept

**Chvíle.** One day told as one road. The page starts with the couple in sunglasses (hero drawing `couple-cool`, chosen by the couple on 24 Oct 2026), the road leaves the hero as a dashed line, connects every moment of the programme, and later carries guests on to a bed for the night. Black ink drawings on white, coloured by soft hand-tinted fills, with whole sections in the colours of the palette „Májová záhrada“.

Tone: minimal, professional, cheerful. Warm Slovak, *vy* form, short sentences.

## Visual grammar (do / don't)

| Do | Don't (rejected in review) |
| --- | --- |
| Black #111111 for text, controls and line drawings on white or ivory | Dark olive ink |
| Colour as a flat full-width section (ivory, apricot, sage, peony) | Offset coloured copies, hard or soft shadows |
| White or ivory drawings on coloured sections, oversized and cropped by the section edge | Borders on buttons, cards, photos or swatches |
| „Riso tint“: two soft organic colour blobs under a black drawing | Coloured discs behind landmarks; die-cut stickers |
| Flowers from the same pack as small accents | Stars or sparkles as decoration |
| Palette shown as named dabs with what each colour stands for | Hex codes shown to guests |
| Flat pill buttons; hover inverts to black | Text on the triptych's centre panel |
| Text links: 2px underline, a second one draws in from the left on hover (`.link`) | Underlines that change thickness or colour without moving |

## Tokens

Three layers. Components reference semantic or component tokens, never primitives directly. One exception: where a colour is chosen for itself rather than for a reusable role, it names the palette primitive (section bands, a `Tint`'s `--c` / `--c2`, dabs, FAQ rows' open colours, the golden hour's phase fields, white cards, pills, pins and roads on coloured bands, the apricot error marks, the butter notice). Ink, secondary ink, ground, quiet surfaces, accents and selection always go through the semantic layer. Source: `wedding-site/src/styles/tokens.css`.

### Primitive colour

| Token | Value | Name in the palette |
| --- | --- | --- |
| `--white` | #FFFFFF | Biela |
| `--ivory` | #F6F2EA | Teplá slonovina |
| `--sage` | #93A17F | Šalviová |
| `--peony` | #D8A0A6 | Pivonková |
| `--apricot` | #D98962 | Marhuľová |
| `--butter` | #E4C765 | Masložltá |
| `--linen` | #C7B69A | Prírodný ľan |
| `--blue` | #7C9CBC | Holubia modrá (palette section only; replaces Slonovina there). Derived to match sage: OKLCH lightness 0.68, chroma 0.06 |
| `--olive` | #46513D | Tmavá oliva (reserved; not used as ink) |
| `--black` | #111111 | Ink |
| `--black-soft` | #4A4A4A | Secondary ink |

### Semantic

| Token | Maps to | Use |
| --- | --- | --- |
| `--ground` | white | Page background |
| `--ink` | black | Text, drawings, primary button |
| `--ink-soft` | black-soft | Secondary text on white and ivory only |
| `--surface-quiet` | ivory | Quiet bands, FAQ rows, triptych sides |
| `--accent-underline` | apricot | Hover underlines (decoration) |
| `--accent-current` | ink | Nav current-section underline (a state, so 3:1 or more) |
| `--selection` | butter | Text selection |

Contrast: black on every palette colour passes AA for body text (lowest is black on sage, 6.9:1). White text is never set on the light palette colours (sage, peony, apricot, butter, linen, dove blue): on those bands text is ink, and only drawings, cards and the dashed road stay white. White text sits only on ink, on olive (the golden hour's Súmrak field) and on the map's blue parking sign. `--ink-soft` is used only on white and ivory (on sage or apricot it falls to 3.2:1).

### Component

| Token | Value |
| --- | --- |
| `--btn-h` | 52px (44px in the nav) |
| `--btn-radius` | 999px |
| `--card-radius` | 20px |
| `--photo-radius` | 18px |
| `--field-radius` | 14px 14px 4px 4px (inputs) |
| `--tip-radius` | 12px (tooltip) |
| `--focus-radius` | 4px (focus ring) |
| `--route-width` | 2.5px, dash 7 / 9 |
| `--nav-h` | 68px |

The Instax photo cards are the one place under these radii: 6px card, 2px frame, as on the film.

### Type

Fraunces (variable, opsz, weight 600 for display, 300 italic for the ampersand) and DM Sans (400–600). Both SIL OFL, self-hosted through `next/font`, subsets latin and latin-ext (Slovak glyphs verified: ľ š č ť ž ý á í é ä ô ň ď ĺ ŕ).

| Role | Family | Size (fluid) | Notes |
| --- | --- | --- | --- |
| Names (hero) | Fraunces 600 | 3rem → 11rem (capped at 14.5svh so the hero fits one screen) | `&` italic 300 |
| Section title h2 | Fraunces 600 | 2.4rem → 5rem | line-height .96, tracking −.025em |
| RSVP title | Fraunces 600 | 3rem → 7.5rem | |
| h3 | Fraunces 600 | 1.4rem → 2rem | |
| Date | Fraunces 500 | 1.5rem → 2.8rem | tabular figures |
| Lead | DM Sans 400 | 1.1rem → 1.35rem | max 46ch |
| Body | DM Sans 400 | 1.0625rem (17px) | line-height 1.5; rem so it follows the guest's font-size setting |
| Small | DM Sans | 0.9375rem (15px) | places, notes; `--text-caption` 0.875rem (14px) for captions and hints, never smaller |

### Space and layout

Gutter `clamp(16px, 4vw, 64px)`, content width 1200px, section padding `clamp(64px, 9vw, 140px)`. Breakpoints: 900px (triptych, palette, FAQ and stay stack), 760px (nav collapses, programme becomes single column), 520px (dense palette). No horizontal scroll at 320px.

### Motion

Language („Pozvánka sa kreslí“: the invitation is drawn as it is read): each drawing is **inked** first and its colours then **drop** onto the paper one by one, splash and dry, every line of text is **written**: inked in the direction of reading behind one soft edge, line after line, cards, pills and buttons are **brushed** in, the prints **develop**, the road **draws** with scroll. On interaction drawings **nudge**, colour **slips** off register and **drifts** with the mouse, ink is **brushed** across a button, underlines **draw** from the left, and a choice **nods** once. The full inventory, mechanics, rules and the checklist for new components live in `MOTION.md`; the reasoning behind phases A–D is in `planning/MOTION-PROPOSAL.md`.

| Token | Value |
| --- | --- |
| `--ease-out` | cubic-bezier(.22, 1, .36, 1) |
| `--ease-stamp` | cubic-bezier(.2, .9, .3, 1.08) (stamps, pin drops, pops, nods) |
| `--ease-settle` | cubic-bezier(.3, .7, .2, 1) (prints developing) |
| `--t-press` / `--t-hover` / `--t-sweep` / `--t-nudge` | 140 / 180 / 260 / 450ms |
| `--t-reveal` / `--t-stamp` | 700 / 600ms (phones 550 / 550) |
| `--t-ink` / `--t-drop` / `--t-dry` | 950 / 720 / 1600ms (phones 850 / 660 / 1600) |
| `--ease-ink` | cubic-bezier(.45, .05, .25, 1) |
| `--ease-write` | cubic-bezier(.25, .4, .3, 1) (text inked in) |
| `--rv-y` / `--rv-x` | 22px (phones 12px) / 16px |
| `--press` / `--press-card` / `--press-small` | 0.97 / 0.985 / 0.94 |

- Every hidden state sits under `html.mo` (JavaScript, no `?static`, no reduced motion), so no JavaScript, reduced motion and `?static` show everything in place; reduced motion makes every remaining transition snap.
- Hover only on devices that hover (`@media (hover: hover)`); every tappable control presses; focus is instant.
- One hero moment per section; at most one idle loop per viewport; no parallax on text; overshoot only on drawings, pins and checks.

## Components

| Component | Spec |
| --- | --- |
| Tint | Wrapper around a black drawing with `--c` (large blob) and `--c2` (small blob). Mirrored variant for even programme rows. |
| Button | Pill, no border. Variants: solid (ink), tint (`--c`, default ivory). Hover (mouse): ink background, white text. Press: scale 0.97; on touch the press also inverts. Focus: 3px ink outline, 3px offset. |
| Nav | Sticky, white at 92% with blur. Mark „B & M“, five anchors, peony pill to RSVP. Under 760px a Menu button opens a panel; Escape or a press outside closes it. Current section gets the ink underline; hover sweeps apricot. |
| Programme | `<ol>` of events from `content/events.ts`. Desktop: landmarks alternate left and right of the centre with text opposite; the dashed road is an SVG path through landmark centres. Phone: landmark left, text right. Without a time an event shows its relative time (e.g. „Po obrade“), otherwise no time line; the couple chose this over „Čas upresníme“ for the evening at the barn. |
| Milestone | Where the hero's road leaves the first screen: the dashed road passes a large Fraunces number of days left („217 dní do svadby“; „Dnes“ on the day; „Svoji“ after), the save-the-date drawing tinted peony and butter, and a butter „Pridať do kalendára“ disclosure with Google and .ics links. No JavaScript: the date instead of the number. |
| Places | Triptych: ivory, apricot (couple-kiss only), ivory. Oversized coloured drawings cropped by the panel. Map button only when a verified URL exists. |
| Pár prosieb | White section between the places triptych and the map (`#prosby`, no nav link). Centred title with rose sprig and a one-line lead, then three requests in the order of the day, each a black drawing with the white sticker edge on two riso tints (120px on phones, so the colour shows past the edge), a small ivory „when“ pill, a Fraunces title and one or two sentences: „Pohodlná obuv“ (dancing couple, when getting ready), „Namiesto darov a kytíc“ (sealed envelope, at the congratulations), „Niečo teplé na večer“ (lantern, as evening falls). The middle one sits lower, like the palette dabs. Phones: drawing left, text right. Copy lives in `content/requests.ts`. |
| Map („Zo Skrabského do Zlatníka“) | Butter field, edge-to-edge drawn map to scale, north up, from real coordinates (the church in Skrabské at the top, the road south through Vyšný Žipov to the Hlinné junction, then west to Zlatník; the Topľa east of the road). Asphalt-grey road band (`--map-road`, side roads narrower) with the white dashed centre line; the Topľa, the Ondava, Domaša and the pond in dove blue (`--map-water`); woods in sage, villages and Vranov as grey plans (`--map-plan`) with italic names (`--map-place`) and small ink signposts; a blue parking sign at the barn (`--map-sign`); church, barn and lantern as black drawings with the white sticker edge, each a link. The wedding car drives the road with scroll (halfway when the map is centred), parked halfway without JavaScript or with reduced motion. Legend of three stops with addresses and navigation links below. |
| Palette | Title across the top. Under it on the left the lead, the hint and the six colours as a list (dab with organic radii, name, meaning), on the right the line-up of the bride and five bridesmaids (`wedding-site/public/gowns.svg`, black line art), sticky while the list is read; on a 1440 × 900 screen all of it fits at once. The n-th colour dresses the n-th woman from the left (sage, peony, apricot on the bride, butter, linen, dove blue). Dove blue stands in for ivory here only. Only one dress is coloured at a time, the dress alone: the gaps under the arms and between the women stay white. It is the one under the mouse on desktop (over its colour or over the woman herself), or the last one tapped. Under 900px the line-up sits between the copy and the list and stays under the nav while the list scrolls; the list runs three to a row on tablets and one per row on phones. |
| Zlatá hodina (`#zlata-hodina`) | White section between Palette and Stay, no nav link: the light on the wedding evening at the barn, from real data (`content/sun.ts`, generated; sources in `scripts/sun/`). Head: „Zlatá hodina v Zlatníku“ left, lead right (sunset and the hill time filled in from the data). **Sky:** full-bleed panorama, 220–520px tall, sized so sky, slider and the readout band with the compass fit the screen together (phones 150–260px), time 18:30–22:30 across, sun height −8° to 17° up, one flat palette field per phase as wide as it lasts (Podvečer ivory, Zlatá hodina butter, Za kopcom apricot, Západ peony, Modrá hodina dove blue, Súmrak olive with white text), each named at its top left with its time (the hill time as „≈ 20:00“). The land is sage, its edge the real terrain horizon in the sun's direction; the sun's road is the page's dashed route, ink in the sky and white under the ground with −4° and −6° marked; the sun is an ink circle on butter over an apricot plate, set behind the hill. Night field: white lantern and the darkness and moonrise times. **Slider:** native range, track = dashed road spanning the sky exactly (the thumb sits under the sun), hour ticks; the thumb is a 34px ink dot with a white ‹ › grip. Sky, slider and the readout band form one stage held still while scroll walks the evening; its label tells the guest they can also drag the sun on the compass. **Readout band:** big Fraunces time, phase name and one sentence (stacked in one cell so the readout keeps the longest one's height; 15px on phones), then sun height, direction and „Váš tieň“ (a 1.7 m guest's shadow; „žiadny“ once the sun is behind the hill); „Práve teraz“ pill on the wedding day. **Moments list** (colour dab, time, sentence) visible up to 900px, where the sky's labels are hidden; screen readers always (the sky is `aria-hidden`). **Compass** (right of the readout, 36svh, 220–340px; phones beside the time, 150px): north-up ivory disc with the barn's OSM footprint in ink and its glazed west gable in butter, the day's arc dashed from sunrise to the golden hour, then the evening in the sky's own fields (butter, apricot, peony, blue, olive); the sun sits on that arc at the current azimuth with a ‹ › grip and can be dragged along it, and butter rays fall on the glass while it is above the hill. Labels in HTML over it: S/V/J/Z, „východ 4:37“ inside the northeast, „západ 20:26“ outside the northwest, „Stodola · 32 m“ (length from the footprint) above the east wing, „presklená stena sály“ under the gable; phones keep only S. **Počasie v ten deň** (right after the stage), told as one more stretch of the road: words on top (title and the estimate from 15 years left; right a bold „Ešte sa môže zmeniť.“ line telling guests to watch the forecast about a week before, and two ivory pills: umbrella in the car, shoes for the grass), then four stops on the dashed road, each a black drawing on two riso tints with the white sticker edge (13vw, 120–190px) of what you'll reach for at that hour, the time, its usual range in Fraunces and one line: Popoludní 22–25° (sunglasses, butter/apricot), Večer 17–19° (disco ball, apricot/peony), O 23:00 14–16° (tuxedo jacket over the shoulders, blue/butter), Nad ránom 10–13° (coffee and croissant, sage/blue). Each stop sits lower than the last by how much cooler it is, so the road runs downhill into the night. Phones: the road turns and runs down the left, drawing (104px) left, words right, like the night's stay. A planning estimate from ERA5 (Open-Meteo, 22. 5.–5. 6. 2012–2026, 225 days), not a forecast. At the end one short line, an ⓘ and „Vypočítané zo skutočných údajov“, opens a dark tip above it listing the sources (sun, hill, weather and its 25 km model caveat, the barn's OpenStreetMap footprint with its credit); it closes on Escape or a press outside. |
| Photos | Ivory band with the camera by the title. A large white-matted print anchors a compact grid of smaller prints. On phones the large print sits at the upper left of a four-column grid. Previews share a light warm tint and are cropped around the couple. Each print opens a viewer with the uncropped image at its source resolution. |
| Stay | Sage band, white lantern, stops on a dashed road, last stop is the morning (coffee). |
| FAQ | Native `<details>`, ivory rows, open row takes butter, peony or sage. |
| RSVP CTA | Peony band, „Prídete?“, white envelope cropped, white rose corner on desktop. |
| Closing | Sage band, white garland, names in Fraunces, date, links. A 2px ink rule on top closes the page: the one rule on the site, kept on purpose. |
| RSVP page | Separate route `/rsvp`, the last stop of the road. Cover: italic kicker „Posledná zastávka na ceste“, „Prídete?“, tinted envelope with a rose spray; the cover's dashed road runs straight down into the form. Form: numbered stops on the road (black pin, sage once answered, peony end stop at the button): name → yes/no picture cards (champagne on sage, bouquet on peony, round check) → guests −/+ stepper with a required name for every guest after the respondent (respondent shown as place 1, „vy“; names come back if the count goes up again) → diet chips over free text → message (`#sprava`). „No“ hides the guest and diet stops and the numbers close up. Ivory invitation card beside it (date, Sobáš, Oslava, Odpoveď), sticky on desktop, after the form on phones. Errors focus the first wrong field and clear once answered. Thank-you: the road ends at a drawing (dance for yes with calendar buttons and links, bouquet for no). Never reports success unless the server confirms delivery. Every „Potvrdiť účasť“ (hero, nav, menu, CTA band, footer) links to `/rsvp`. |
| Pripravujeme `/pripravujeme` | What production shows in place of every guest page until the invitation opens (`content/launch.ts`). One white screen in the hero's grammar: the couple in sunglasses on peony and butter with the rose and ranunculus blooms, italic kicker „Pozvánka sa ešte kreslí“, names, date, places line, one sentence („Program, miesta aj potvrdenie účasti sem pridáme čoskoro…“) and the butter „Pridať do kalendára“ disclosure. A dashed road runs edge to edge along the bottom with the wedding car (it faces left) parked left of centre (at a fifth of the width on desktop, clear of the open calendar menu), wheels on the line. No nav. |
| Share image (`opengraph-image.png`) | The link preview, 1200 × 630, white. The date „29.05.“ in Fraunces 600 at 344px is the one big thing, whole and centred along the bottom. Above it the couple in sunglasses (peony and butter tints) between two mirrored rose sprays (apricot and butter left, sage and peony right). Two bouquets reach in from the sides, tilted 25°, stems cut by the edge (daisies on butter and dove blue left, ranunculus on peony and sage right). Corners as a pair at 54px, 64px from the edges: names „Barbora & Michal“ left over „Skrabské · Zlatník · 2027“, the ask „Môžeme s vami rátať?“ right over the six palette dabs. Every drawing has the sticker edge, a little wider than on the page so it holds at preview size. Source `wedding-site/scripts/og-image.html`, rendered with `npm run og`. |
| Admin `/admin` | The wedding's back office, Operate mode with its own look on the site's palette and fonts (`admin.css`, namespaced `adm-`). Warm paper ground #F5F3EE, white 12px-radius panels on a 7% ink hairline, an ink #151412 sidebar (mark „B & M“ in Fraunces, date and days left in butter, the sections as 40px rounded rows with the active one on a lifted ink step and a butter icon, then a raised account card holding the signed-in person and the Sheet status and sync, and the link to the site and sign-out below it) that becomes a sticky top bar (mark, date and days left, the Sheet sync when changes wait, the signed-in disc) plus a bottom tab bar under 1024px (active tab = butter pill behind a 22px icon; Prehľad, Odpovede, Pozvaní, Hostia, and „Viac“, which opens a bottom sheet with Ubytovanie, Obsah webu and Aktivita as 52px rows, then the signed-in person, „Zobraziť web“ and „Odhlásiť sa“, and takes the open page's name and icon while one of them is shown). **Installed phone app:** `viewport-fit=cover` with an opaque „black“ status bar; the top bar, tab bar, page column and sheets pad by the safe areas (home indicator, landscape notch). Every touch screen, landscape phones included, gets 44px targets and 16px fields. Each route has a skeleton (`loading.tsx`, `Skeletons.tsx`) built from the page's real column, title and card shapes; the shell streams the counts so a cold launch paints at once. Sheets have a grabber and swipe down to close, lift above the keyboard (`--adm-kb`), and a form with unsaved changes (`Drawer keep`) closes only by its X or Zrušiť. Coming back to the app after a minute refreshes the data; short confirmations show as an ink pill toast above the tab bar. Errors and missing pages stay inside the shell. The overview's lead tile („Prídu“) is ink like the sidebar, with an adults/kids split bar. Fraunces only for page titles, KPI numbers, the donut figure and the drawer title; everything else DM Sans 12–15px (lists and chart text 13px) with tabular figures. Controls share one scale and one shape: every single-line control is a pill (buttons, fields, selects, search, chips, segmented controls, tabs; active = ink, or a white pill sliding on the tone track), multi-line text is a 16px-radius box, menus and popovers are 16px-radius panels whose 12px-radius rows sit concentric inside them. Desktop sizes: buttons 36px (sm 32, xs 28, lg 40), fields and selects 36px, segmented tracks 36px with 28px pills in a 4px inset, 13px labels and 16px icons; the primary button carries a 1px inner highlight, outline buttons sit white on a hairline with a soft resting shadow. Touch screens raise every control to 44px with 15px button labels (14px chips and segmented options) beside 16px field text. Keyboard focus is a 2px offset ink outline (butter in the ink chrome). Form fields and tables may have 1px rules. Data colours are deeper steps of the palette, validated for colour-blind separation on white: coming #527C33 (sage), not coming #C46F7D (peony), waiting #D1A127 (butter), always with a text label; status pills use the soft palette colour with a dot in the data colour. Sides: bride peony, groom dove blue, both linen. Charts are shadcn `chart` on recharts 3 (pinned): „Priebeh odpovedí“ switches between the running total of confirmed guests (area, invited total dashed, deadline marked, padded to at least 14 real days) and yes/no replies per day (stacked bars); a donut of invitations by status with the share answered in its hole and a labelled count per status; „Rozdelenie hostí“ switches between side and invite group as thin stacked bars with per-part counts under each bar and a screen-reader table. Every chart has an aria summary and visible numbers, so butter (2.4:1 on white) never carries a value alone. Filter chips on phones take a full row of their own, tighter and growing to fill it when every chip fits; a row that still overflows swipes sideways and fades out at whichever end hides more chips, so a cut chip never looks broken. On Pozvaní the side filter drops beside the sort there, the two selects in equal halves with the count under them. Tables become cards under 768px; Pozvaní and Odpovede (including the not-yet-invited list) get purpose-built row cards instead (`RowCard` in `DataTable.tsx`): a header of the initials disc beside the name (status pill on its line) and the members or party as one muted line under it, then the body at the card's full width, never indented under the disc: one wrapping meta line (side pill, group, people count; or guests, invitation, date), a paper-tone box for diet and message, and at most one action in a hairline footer with its context on the left (Pripomenúť with the reminder state, Priradiť with the suggested invitation, Presunúť medzi aktívne). The whole card opens the drawer. Lists on the overview are whole-row links; overview lists and every table name cell start with an initials disc tinted by state (coming sage, declined peony, waiting butter, else neutral), hidden in print and, on the wide invites table, between 768 and 1279px. Icons are Hugeicons (free stroke set, pinned) through `components/admin/Icon.tsx`: one 1.6px stroke, always beside or inside a visible label; the overview tiles, card titles and the guests summary carry a glyph on a soft tile, rows and buttons do not. Details open in a bottom sheet on phones and a centred modal from 768px (the only floating shadows: drawer, tooltip, popover, sticky save bar; resting controls get at most a 1–2px lift: the outline button, the segmented pill and the active sidebar row). Forms list people one row each: an invitation's names as single fields with a remove button and „Pridať meno“; an answer's guests as paper-tone rows (name, adult/child, diet) with „Pridať hosťa“, Enter moving to or adding the next row. „Na potvrdenie“ on Odpovede is a card of paper-tone tiles, one per unsettled answer or invitation with people extra, each with its one-tap fix (Priradiť, a searchable invitation picker in a popover, Nová pozvánka, Pridať na pozvánku); people are marked „navyše“ (review tint) or „voľné miesto“ (info tint). Motion (tokens and table in MOTION.md): state changes 200ms; a 280ms fade-and-lift when a page opens after its skeleton; lists rise in a 30ms stagger; buttons press to 0.97 and rows to 0.985; the active tab pill springs out of its icon and changed counts pop; charts draw in once (400–600ms) and breakdown bars grow from the left with a 50ms stagger; travel and scale are off under reduced motion. Prints the guest and kitchen lists without the shell. **Hostia a kuchyňa:** a „Prehľad stravovania“ card (portions per main course × age in a table under one thin part-of-whole bar on an ordinal green ramp, the more plant-based the darker: standard #A6BD6E, vegetarian #6B8F33, vegan #365E1C, validated; and adjustments as paper-tone rows with a tinted glyph tile, names and a Fraunces count, each a link to the filtered guest list). Diet marks are 24px pills, glyph plus word, never colour alone: plant menus sage, gluten butter, lactose dove blue, allergens and unnamed allergies peony, other requests linen; on paper they keep a 1px ink ring. Allergy rows take a peony tint. Each diet cell ends in a quiet ghost control (pencil, or „+ Pridať“ when empty) that opens a popover: the RSVP's four quick choices as pill toggles (ink when on), a textarea with a 200-character count, a paper-tone „Kuchyňa uvidí“ preview of the marks, then „Odstrániť“ (destructive ghost) left and „Zrušiť“ / „Uložiť“ right; 44px targets on phones, 16px from the screen edges. The guest list groups by household, invite group or side under plain heading rows (on phones a line above the cards, not a card). „Exportovať“ is one dropdown (print, CSV files); „PDF pre kuchyňu“ is the ink button. The catering report `/admin/kuchyna` is one A4 sheet (`@page kuchyna`, 12 mm margins, page numbers bottom right): Fraunces title over a 2px ink rule, five key numbers on paper tiles (allergies on peony), the portions table and adjustments side by side, then everyone with a note grouped as allergies, vegan, vegetarian, other, each with marks and the guest's words in quotes; each group's title sits in its table head, so it repeats on a continuation page and never ends a page alone. Tables print as tables (the phone card layout is screen-only). **Ubytovanie:** the same rhythm as Hostia: five headline numbers on soft glyph tiles, then „Prehľad ubytovania“ (one thin part-of-whole bar by place over a place × payer table, „Bez miesta“ hatched in the input tone instead of a fourth hue; places are categorical and validated on white across all pairs: Penzión Hlinné #3E6CA8, Zlatník #C47A2A, Iné #A44D70, each with its name beside it; phones shorten the payer headers to My / Sami / ?), and „Čo ešte doriešiť“ as the paper-tone rows of the kitchen card. „Kto spí kde“ edits in place without a save button: a native select with the place's dot, a My / Sami / Nevieme segmented control, a note field under „Iné“, and a quiet × to remove; groups (household or place) start collapsed behind a chevron (a search or filter opens them), their heading line still saying the place and payer (or the payer split), and a household's heading carries the same controls for everyone in it. „Pridať hostí“ opens the drawer: checkboxes per person with a „celá domácnosť“ box per household, then place and payer, and below it a by-name form. |

## Illustration

One family: the whimsical pack (`doodles/whimsical/`). Outlines are filled paths, so colour is set on the root `<svg>` with a `fill` attribute; stroke-drawing is impossible. Curated set and colours: `wedding-site/art-manifest.json`. Licence record for the pack is still pending.

## Writing

Slovak only. Unknown facts are written as natural Slovak placeholders („Čas upresníme“, „Adresu doplníme“), never invented. Placeholders live in content data as `null` so they are easy to find.
