import { test } from "node:test";
import assert from "node:assert/strict";
import { compareFirst, memberMatch, comparePerson, compareHousehold, firstKey, nameKey, personKey, sameFirst, sameSurname, stem, suggestInvites, words } from "../src/lib/match.ts";

test("words drop diacritics, punctuation, titles and „ml.“", () => {
  assert.deepEqual(words("  Ing. Ján  NOVÁK, ml. "), ["jan", "novak"]);
  assert.deepEqual(words("Mária-Anna Kováčová"), ["maria", "anna", "kovacova"]);
  assert.equal(nameKey("Novák Ján"), nameKey("ján novák"));
  assert.equal(nameKey("🙂 !!"), "");
});

test("surname stems join the forms of one family", () => {
  for (const [a, b] of [
    ["Novák", "Nováková"],
    ["Novák", "Novákovci"],
    ["Hruška", "Hrušková"],
    ["Hudec", "Hudcová"],
    ["Kováčik", "Kováčiková"],
    ["Fiktívny", "Fiktívni"],
  ])
    assert.ok(sameSurname(words(a)[0], words(b)[0]), `${a} ~ ${b}`);
  assert.ok(!sameSurname("novak", "kovac"));
  assert.ok(!sameSurname("nova", "nov"), "too short to call");
  assert.equal(stem("testova"), "test");
});

test("first names: diminutives and typos, not different names", () => {
  assert.ok(sameFirst("hanka", "hana"));
  assert.ok(sameFirst("janko", "jan"));
  assert.ok(sameFirst("zuzka", "zuzana"));
  assert.ok(sameFirst("emka", "ema"));
  assert.ok(!sameFirst("miso", "michal"));
  assert.ok(!sameFirst("eva", "jan"));
});

test("a typed person against a listed one", () => {
  assert.equal(comparePerson("Cyril Vzor", "Vzor Cyril"), "exact");
  assert.equal(comparePerson("beata testova", "Beáta Testová"), "exact");
  assert.equal(comparePerson("Hanka Ukážková", "Hana Ukážková"), "alias");
  assert.equal(comparePerson("Ukážková Hanka", "Hana Ukážková"), "alias");
  assert.equal(comparePerson("Barča Kováčová", "Barbora Kováčová"), "alias");
  assert.equal(comparePerson("baska kovacova", "Barbora Kováčová"), "alias");
  assert.equal(comparePerson("Eva Novák", "Eva Nováková"), "alias", "same first name, another form of the surname");
  assert.equal(comparePerson("Marek Ukážka", "Martin Ukážka"), "similar", "a shared prefix is only a guess");
  assert.equal(comparePerson("Ján Ukážka", "Jana Ukážková"), "similar", "Ján and Jana are two people");
  assert.equal(comparePerson("Ján Novák", "Ján Nosák"), "similar", "a typo in the surname is only a guess");
  assert.equal(comparePerson("Peter Ukážka", "Hana Ukážková"), "surname");
  assert.equal(comparePerson("Ján Kováč", "Ján Novák"), null);
  assert.equal(comparePerson("Ján", "Ján Novák"), null, "a first name alone is never enough");
});

test("a typed name against a household label", () => {
  assert.equal(compareHousehold("Novákovci", "Novákovci"), "exact");
  assert.equal(compareHousehold("Eva Nováková", "Novákovci"), "surname");
  assert.equal(compareHousehold("Eva Nováková", "Rodina Novákova"), "surname");
  assert.equal(compareHousehold("Eva Kováčová", "Novákovci"), null);
});

test("suggestions rank a nickname over the surname alone", () => {
  const invites = [
    { id: "s", household: "Ukážkovci", members: ["Gabriel Ukážka"] },
    { id: "h", household: "Ukážková Hana", members: ["Hana Ukážková"] },
    { id: "x", household: "Iní", members: ["Ján Iný"] },
  ];
  const s = suggestInvites(["Hanka Ukážková"], invites);
  assert.deepEqual(s.map((x) => [x.inviteId, x.kind]), [["h", "alias"], ["s", "surname"]]);
  assert.equal(s[0].listed, "Hana Ukážková");
  assert.deepEqual(suggestInvites([""], invites), []);
});

test("known Slovak nicknames share one first name", () => {
  for (const [a, b] of [
    ["barca", "barbora"],
    ["baska", "barbora"],
    ["bara", "barbora"],
    ["miso", "michal"],
    ["durko", "juraj"],
    ["katka", "katarina"],
    ["zuzka", "zuzana"],
    ["palo", "pavol"],
    ["fero", "frantisek"],
  ])
    assert.equal(firstKey(a), firstKey(b), `${a} = ${b}`);
  assert.notEqual(firstKey("jan"), firstKey("jana"));
  assert.notEqual(firstKey("martin"), firstKey("marek"));
});

test("a first name alone against a listed person", () => {
  assert.equal(compareFirst("Barča", "Barbora Kováčová"), "first");
  assert.equal(compareFirst("Kováčová", "Barbora Kováčová"), null, "a surname alone is not a first name");
  assert.equal(compareFirst("Eva", "Barbora Kováčová"), null);
  assert.equal(compareFirst("Barbora Kováčová", "Barbora Kováčová"), null, "only for one-word names");
});

test("nicknames count once: „Barča Kováčová“ is „Barbora Kováčová“", () => {
  assert.equal(personKey("Barča Kováčová"), personKey("Barbora Kovacova"));
  assert.notEqual(personKey("Ján Novák"), personKey("Jana Novák"));
});

test("a one-word name takes the surname of the people it came with", () => {
  const invites = [
    { id: "k", household: "Kováčovci", members: ["Barbora Kováčová"] },
    { id: "h", household: "Hudcovci", members: ["Barbora Hudcová"] },
  ];
  const s = suggestInvites(["Barča", "Peter Kováč"], invites);
  assert.deepEqual(s[0] && [s[0].inviteId, s[0].kind], ["k", "alias"]);
  assert.equal(s[0].typed, "Barča");
  // Alone, a first name only hints at both.
  assert.deepEqual(suggestInvites(["Barča"], invites).map((x) => [x.inviteId, x.kind]).sort(), [["h", "first"], ["k", "first"]]);
});

test("one-word names on the list match the same name typed", () => {
  assert.equal(memberMatch("Barča", ["Barča"])?.kind, "exact");
  assert.equal(memberMatch("Baška", ["Barča"])?.kind, "first");
  assert.equal(memberMatch("Eva", ["Barča"]), null);
});
