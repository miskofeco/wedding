import { test } from "node:test";
import assert from "node:assert/strict";
import { readDiet, summarizeDiets } from "../src/lib/diet.ts";
import { looksLikeAllergy } from "../src/lib/records.ts";

test("an empty note is the standard menu with nothing to watch", () => {
  assert.deepEqual(readDiet(""), { menu: "standard", needs: [], allergens: [], alert: false, other: false, noted: false });
  assert.equal(readDiet("   ").noted, false);
});

test("the RSVP chips are recognised, alone and together", () => {
  assert.equal(readDiet("vegetariánska").menu, "vegetarian");
  assert.equal(readDiet("vegánska").menu, "vegan");
  assert.deepEqual(readDiet("bezlepková").needs, ["gluten"]);
  assert.deepEqual(readDiet("bez laktózy").needs, ["lactose"]);
  const both = readDiet("vegetariánska, bezlepková, bez laktózy");
  assert.equal(both.menu, "vegetarian");
  assert.deepEqual(both.needs, ["gluten", "lactose"]);
  assert.equal(both.other, false);
});

test("vegan wins over vegetarian; a stricter menu is never lost", () => {
  assert.equal(readDiet("vegetariánska, vegánska").menu, "vegan");
});

test("named allergens are listed and flagged for the kitchen", () => {
  const nuts = readDiet("Alergia na orechy a arašidy");
  assert.deepEqual(nuts.allergens, ["nuts", "peanuts"]);
  assert.equal(nuts.alert, true);
  assert.equal(nuts.other, false);
  assert.deepEqual(readDiet("alergia na ryby a morské plody").allergens, ["fish", "seafood"]);
  assert.deepEqual(readDiet("bez vajec, sezam").allergens, ["eggs", "sesame"]);
  assert.deepEqual(readDiet("sója, zeler, horčica").allergens, ["soy", "celery", "mustard"]);
  assert.deepEqual(readDiet("nesmie mliečne výrobky").allergens, ["milk"]);
});

test("words about how serious it is are not another request", () => {
  assert.equal(readDiet("alergia na orechy, nosí EpiPen").other, false);
  assert.equal(readDiet("Celiakia – prísne bez lepku, aj bez krížovej kontaminácie").other, false);
});

test("celiac disease is gluten-free and an alert", () => {
  const d = readDiet("Celiakia, prosím bez lepku");
  assert.deepEqual(d.needs, ["gluten"]);
  assert.equal(d.alert, true);
});

test("anything the categories don't cover is marked as another request", () => {
  const huby = readDiet("nejem huby");
  assert.equal(huby.menu, "standard");
  assert.equal(huby.other, true);
  const mixed = readDiet("vegetariánska, nejem huby");
  assert.equal(mixed.menu, "vegetarian");
  assert.equal(mixed.other, true);
  // Pork only: not vegetarian, and not lost either.
  const pork = readDiet("bez bravčového mäsa");
  assert.equal(pork.menu, "standard");
  assert.equal(pork.other, true);
  assert.equal(readDiet("bez mäsa").menu, "vegetarian");
  // Butter (maslo) is not meat.
  assert.equal(readDiet("bez masla").menu, "standard");
});

test("the summary counts menus by age and each need once per person", () => {
  const people = [
    { kid: false, dietary: "" },
    { kid: false, dietary: "vegetariánska, bezlepková" },
    { kid: true, dietary: "vegetariánska" },
    { kid: false, dietary: "vegánska" },
    { kid: true, dietary: "alergia na orechy" },
    { kid: false, dietary: "nejem huby" },
  ];
  const s = summarizeDiets(people);
  assert.equal(s.total, 6);
  assert.equal(s.adults, 4);
  assert.equal(s.kids, 2);
  assert.deepEqual(s.menu.standard, { adults: 2, kids: 1 });
  assert.deepEqual(s.menu.vegetarian, { adults: 1, kids: 1 });
  assert.deepEqual(s.menu.vegan, { adults: 1, kids: 0 });
  assert.equal(s.needs.gluten, 1);
  assert.equal(s.needs.lactose, 0);
  assert.deepEqual(s.allergens, [{ id: "nuts", count: 1 }]);
  assert.equal(s.alert, 2); // bezlepková and the nut allergy (looksLikeAllergy)
  assert.equal(s.other, 1);
  assert.equal(s.noted, 5);
});

test("a note that says there is nothing is no note at all", () => {
  for (const note of ["nič", "Nemám", "-", "–", "žiadne alergie", "Bez alergií", "Nemám žiadne obmedzenia", "jem všetko", "nie"]) {
    const d = readDiet(note);
    assert.deepEqual(
      { noted: d.noted, alert: d.alert, other: d.other, menu: d.menu, allergens: d.allergens },
      { noted: false, alert: false, other: false, menu: "standard", allergens: [] },
      note,
    );
  }
  assert.equal(summarizeDiets([{ kid: false, dietary: "žiadne alergie" }]).noted, 0);
});

test("one rule for an allergy: the badge, the CSV column and the marks agree", () => {
  for (const note of ["bez vajíčok", "mandle", "kešu", "bezlepková", "intolerancia laktózy", "vegetarián", "nejem huby", "žiadne alergie", "Alergia na orechy"]) {
    assert.equal(looksLikeAllergy(note), readDiet(note).alert, note);
  }
  assert.equal(looksLikeAllergy("bez vajíčok"), true);
  assert.equal(looksLikeAllergy("žiadne alergie"), false);
});
