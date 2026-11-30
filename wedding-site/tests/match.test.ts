import { test } from "node:test";
import assert from "node:assert/strict";
import { comparePerson, compareHousehold, nameKey, sameFirst, sameSurname, stem, suggestInvites, words } from "../src/lib/match.ts";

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
  assert.equal(comparePerson("Hanka Ukážková", "Hana Ukážková"), "similar");
  assert.equal(comparePerson("Ukážková Hanka", "Hana Ukážková"), "similar");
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

test("suggestions rank exact over similar over surname", () => {
  const invites = [
    { id: "s", household: "Ukážkovci", members: ["Gabriel Ukážka"] },
    { id: "h", household: "Ukážková Hana", members: ["Hana Ukážková"] },
    { id: "x", household: "Iní", members: ["Ján Iný"] },
  ];
  const s = suggestInvites(["Hanka Ukážková"], invites);
  assert.deepEqual(s.map((x) => [x.inviteId, x.kind]), [["h", "similar"], ["s", "surname"]]);
  assert.equal(s[0].listed, "Hana Ukážková");
  assert.deepEqual(suggestInvites([""], invites), []);
});
