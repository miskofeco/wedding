// What the kitchen needs to know, read from each guest's free-text diet note.
// The marks are an estimate from words in the note: the kitchen always gets the full text too.
import { fold } from "./match";

/** The main course a person gets. Exclusive: vegan wins over vegetarian. */
export type Menu = "standard" | "vegetarian" | "vegan";
/** Adjustments to whichever menu: several can apply. */
export type Need = "gluten" | "lactose";
/** Named allergens from the EU list of 14 that guests are likely to write. */
export type Allergen = "nuts" | "peanuts" | "fish" | "seafood" | "eggs" | "milk" | "soy" | "sesame" | "celery" | "mustard";

export interface Diet {
  menu: Menu;
  needs: Need[];
  allergens: Allergen[];
  /** Words that usually mean an allergy or intolerance, or a named allergen: the kitchen's attention first. */
  alert: boolean;
  /** Something the categories above don't cover („nejem huby“): read the note. */
  other: boolean;
  /** The person wrote anything at all. */
  noted: boolean;
}

/** The quick choices offered beside the free text, on the RSVP form and in /admin. */
export const DIET_CHIPS = ["vegetariánska", "vegánska", "bezlepková", "bez laktózy"] as const;

export const MENUS: readonly Menu[] = ["standard", "vegetarian", "vegan"];
export const NEEDS: readonly Need[] = ["gluten", "lactose"];
export const ALLERGENS: readonly Allergen[] = ["nuts", "peanuts", "fish", "seafood", "eggs", "milk", "soy", "sesame", "celery", "mustard"];

/** How the guest list can be narrowed; also the `?strava=` values the dining overview links to. */
export const GUEST_FILTERS = ["all", "kids", "noted", "alert", "vegetarian", "vegan", "gluten", "lactose", "other"] as const;
export type GuestFilter = (typeof GUEST_FILTERS)[number];

export const MENU_LABEL: Record<Menu, string> = { standard: "Bežné", vegetarian: "Vegetariánske", vegan: "Vegánske" };
export const NEED_LABEL: Record<Need, string> = { gluten: "Bez lepku", lactose: "Bez laktózy" };
export const ALLERGEN_LABEL: Record<Allergen, string> = {
  nuts: "orechy",
  peanuts: "arašidy",
  fish: "ryby",
  seafood: "morské plody",
  eggs: "vajcia",
  milk: "mlieko",
  soy: "sója",
  sesame: "sezam",
  celery: "zeler",
  mustard: "horčica",
};
export const OTHER_LABEL = "Iná požiadavka";

// Patterns run on folded text (lower case, no diacritics). Each one consumes whole words,
// so what is left over afterwards is what no category covers.
const word = (stem: string) => new RegExp(`\\b\\w*(?:${stem})\\w*`, "g");
const VEGAN = word("vegan");
const VEGETARIAN = /\b\w*vegetar\w*|\b(?:bez|ziadne|nejem|nejedia|nejedla|nejedol)\s+mas[oa]\b|\bbezmas\w*/g;
const NEED_RULES: [Need, RegExp][] = [
  ["gluten", word("lepk|lepok|gluten|celiak|bezlep")],
  ["lactose", word("laktoz|lactose")],
];
const ALLERGEN_RULES: [Allergen, RegExp][] = [
  ["nuts", word("orech|orisk|lieskov|mandl|kesu|pistac")],
  ["peanuts", word("arasid")],
  ["fish", /\bryb\w*/g],
  ["seafood", /\bmorsk\w*(?:\s+plod\w*)?|\b\w*(?:krevet|korys|korovc|makkys|musl|kalamar)\w*/g],
  ["eggs", word("vajc|vajic|vajec")],
  ["milk", word("mliek|mliec")],
  ["soy", /\bsoj\w*|\bsoy\w*/g],
  ["sesame", word("sezam")],
  ["celery", word("zeler")],
  ["mustard", word("horcic")],
];
/** Words that usually mean an allergy rather than a preference, for the kitchen's attention. Covers every allergen stem below. */
const ALLERGY =
  /alerg|anafyl|celiak|lepok|lepk|gluten|orech|orisk|lieskov|mandl|kesu|pistac|arasid|laktoz|mliek|mliec|vajc|vajic|vajec|ryb|morsk|krevet|korys|korovc|makkys|musl|kalamar|sezam|horcic|zeler|soj|histamin|epipen|intoler/;
/** A whole note that says there is nothing: „nič“, „-“, „žiadne alergie“, „jem všetko“. */
const NOTHING =
  /^(?:|nic|nie|ok|x|n a|(?:ja |my )?(?:jem|jeme) vsetko|vsetko|(?:nemam|nemame|ziadn[aeyu]|nic)(?: ziadn[aeyu])?(?: (?:alergi[aeu]|obmedzeni[ae]|poziadav(?:k[ay]|iek)|intoleranci[aeu]|specialn[aeu] (?:strav[auy]|poziadav(?:k[ay]|iek))))?|bez (?:alergii|obmedzeni|poziadaviek|intolerancii))$/;

/** Words that carry no request of their own once the categories are read. */
const FILLER = new Set(
  (
    "a aj ani alebo na pre so s bez nie len iba prosim prosime dakujem dakujeme strava stravu strave jedlo jedla menu " +
    "alergia alergie alergiu alergicky alergicka alergicke alergik intolerancia intoleranciu intolerancie citlivost " +
    "nejem neje nejedia nesmie nesmu ziadne ziadny ziadna vyrobky vyrobkov potraviny plody diagnoza ma mam " +
    // How serious it is, not what to leave out: the alert and the full note carry that.
    "prisne prisna velmi silna silnu tazka pozor nosi epipen adrenalin krizovej krizova kontaminacie kontaminacia stopy stopove"
  ).split(" "),
);

/** One person's note → menu, adjustments, allergens and whether anything is left to read. */
export function readDiet(note: string): Diet {
  let rest = fold(note);
  if (NOTHING.test(rest.replace(/[^a-z0-9]+/g, " ").trim())) {
    return { menu: "standard", needs: [], allergens: [], alert: false, other: false, noted: false };
  }
  const allergyWords = ALLERGY.test(rest);
  const take = (re: RegExp) => {
    let hit = false;
    rest = rest.replace(re, () => {
      hit = true;
      return " ";
    });
    return hit;
  };
  const vegan = take(VEGAN);
  const vegetarian = take(VEGETARIAN);
  const needs = NEED_RULES.filter(([, re]) => take(re)).map(([id]) => id);
  const allergens = ALLERGEN_RULES.filter(([, re]) => take(re)).map(([id]) => id);
  const other = rest.split(/[^a-z0-9]+/).some((w) => w.length >= 3 && !FILLER.has(w));
  return {
    menu: vegan ? "vegan" : vegetarian ? "vegetarian" : "standard",
    needs,
    allergens,
    alert: allergyWords || allergens.length > 0,
    other,
    noted: true,
  };
}

/** The one test for „needs the kitchen's attention“, shared by every badge, list, count and CSV column. */
export const looksLikeAllergy = (note: string) => readDiet(note).alert;

export interface DietSummary {
  total: number;
  adults: number;
  kids: number;
  /** Portions of each main course, split by age. */
  menu: Record<Menu, { adults: number; kids: number }>;
  /** People per adjustment; one person can have several. */
  needs: Record<Need, number>;
  /** Allergens that occur, most frequent first. */
  allergens: { id: Allergen; count: number }[];
  /** People whose note needs the kitchen's attention. */
  alert: number;
  /** People with a request outside the categories. */
  other: number;
  /** People with any note. */
  noted: number;
}

/** Totals for the kitchen. Counts people, so overlapping marks are never added together. */
export function summarizeDiets(people: readonly { kid: boolean; dietary: string }[]): DietSummary {
  const menu = { standard: { adults: 0, kids: 0 }, vegetarian: { adults: 0, kids: 0 }, vegan: { adults: 0, kids: 0 } };
  const needs = { gluten: 0, lactose: 0 };
  const allergens = new Map<Allergen, number>();
  let kids = 0;
  let alert = 0;
  let other = 0;
  let noted = 0;
  for (const p of people) {
    const d = readDiet(p.dietary);
    if (p.kid) kids++;
    menu[d.menu][p.kid ? "kids" : "adults"]++;
    for (const n of d.needs) needs[n]++;
    for (const a of d.allergens) allergens.set(a, (allergens.get(a) ?? 0) + 1);
    if (d.alert) alert++;
    if (d.other) other++;
    if (d.noted) noted++;
  }
  return {
    total: people.length,
    adults: people.length - kids,
    kids,
    menu,
    needs,
    allergens: ALLERGENS.filter((a) => allergens.has(a))
      .map((id) => ({ id, count: allergens.get(id)! }))
      .sort((a, b) => b.count - a.count),
    alert,
    other,
    noted,
  };
}
