import { test } from "node:test";
import assert from "node:assert/strict";
import { dietSummary, isPastDeadline, parseRsvp, submissionKey } from "../src/lib/rsvp.ts";

const form = (fields: [string, string][]) => {
  const f = new FormData();
  fields.forEach(([k, v]) => f.append(k, v));
  return f;
};

test("a household that is coming, with every guest named", () => {
  const r = parseRsvp(
    form([
      ["name", "  Jana   Nováková "],
      ["attending", "yes"],
      ["guests", "3"],
      ["party", "Peter Novák"],
      ["party", "Ema Nováková"],
      ["kid-3", "kid"],
      ["diet-1", "bezlepková"],
      ["diet-3", " alergia   na orechy "],
      ["diet-4", "hidden place, dropped"],
      ["stay", "yes"],
      ["message", "Tešíme sa!\r\nAhoj"],
    ]),
  );
  assert.ok(r.ok);
  assert.deepEqual(r.answer, {
    name: "Jana Nováková",
    attending: true,
    guests: 3,
    party: ["Jana Nováková", "Peter Novák", "Ema Nováková"],
    kids: [false, false, true],
    diets: ["bezlepková", "", "alergia na orechy"],
    dietary: "Jana Nováková: bezlepková\nEma Nováková: alergia na orechy",
    stay: "yes",
    message: "Tešíme sa!\nAhoj",
  });
});

test("not coming drops guests and diet", () => {
  const r = parseRsvp(form([["name", "Jana"], ["attending", "no"], ["guests", "4"], ["diet-1", "vegánska"]]));
  assert.ok(r.ok);
  assert.equal(r.answer.guests, 0);
  assert.deepEqual(r.answer.party, []);
  assert.deepEqual(r.answer.diets, []);
  assert.equal(r.answer.dietary, "");
});

test("one guest's diet is the note alone; an over-long note is refused only for someone coming", () => {
  const r = parseRsvp(form([["name", "Jana"], ["attending", "yes"], ["guests", "1"], ["diet-1", "vegánska"]]));
  assert.ok(r.ok);
  assert.equal(r.answer.dietary, "vegánska");

  const long = "x".repeat(201);
  const r2 = parseRsvp(form([["name", "Jana"], ["attending", "yes"], ["guests", "1"], ["diet-1", long]]));
  assert.ok(!r2.ok && r2.errors["diet-1"]);
  const r3 = parseRsvp(form([["name", "Jana"], ["attending", "yes"], ["guests", "1"], ["diet-2", long]]));
  assert.ok(r3.ok);
  assert.deepEqual(r3.answer.diets, [""]);
});

test("guesthouse interest is optional, and dropped when not coming", () => {
  const base: [string, string][] = [["name", "Jana"], ["attending", "yes"], ["guests", "1"]];
  const pick = (extra: [string, string][]) => {
    const r = parseRsvp(form([...base, ...extra]));
    assert.ok(r.ok);
    return r.answer.stay;
  };
  assert.equal(pick([]), "");
  assert.equal(pick([["stay", "no"]]), "no");
  assert.equal(pick([["stay", "maybe"]]), "");
  const r = parseRsvp(form([["name", "Jana"], ["attending", "no"], ["stay", "yes"]]));
  assert.ok(r.ok);
  assert.equal(r.answer.stay, "");
});

test("diet summary lists only the guests with a note", () => {
  assert.equal(dietSummary(["A B", "C D", "E F"], ["", "", ""]), "");
  assert.equal(dietSummary(["A B", "C D"], ["", "bez laktózy"]), "C D: bez laktózy");
});

test("missing answers and unnamed guests are errors", () => {
  const r = parseRsvp(form([["name", "J"], ["attending", "maybe"]]));
  assert.ok(!r.ok);
  assert.ok(r.errors.name && r.errors.attending);

  const r2 = parseRsvp(form([["name", "Jana"], ["attending", "yes"], ["guests", "2"], ["party", " "]]));
  assert.ok(!r2.ok);
  assert.ok(r2.errors["party-2"]);
});

test("guest count is bounded", () => {
  for (const guests of ["0", "11", "abc"]) {
    const r = parseRsvp(form([["name", "Jana"], ["attending", "yes"], ["guests", guests]]));
    assert.ok(!r.ok && r.errors.guests, guests);
  }
});

test("over-long text is refused, control characters are stripped", () => {
  const r = parseRsvp(form([["name", "x".repeat(101)], ["attending", "no"]]));
  assert.ok(!r.ok && r.errors.name);
  const r2 = parseRsvp(form([["name", "Ja\u0000na\u0007"], ["attending", "no"]]));
  assert.ok(r2.ok);
  assert.equal(r2.answer.name, "Jana");
});

test("the guest form needs a surname for every adult, a child may go by a first name", () => {
  const base: [string, string][] = [["attending", "yes"], ["guests", "3"], ["kid-3", "kid"]];
  const ok = parseRsvp(form([["name", "Lenka Malá"], ...base, ["party", "Peter Malý"], ["party", "Filip"]]), { fullNames: true });
  assert.ok(ok.ok);
  const bad = parseRsvp(form([["name", "Ing. Lenka"], ...base, ["party", "Peter"], ["party", "Filip"]]), { fullNames: true });
  assert.ok(!bad.ok && bad.errors.name && bad.errors["party-2"] && !bad.errors["party-3"]);
  // /admin keeps accepting a first name alone (older answers, notes from a phone call).
  assert.ok(parseRsvp(form([["name", "Lenka"], ["attending", "no"]])).ok);
});

test("submission key accepts only a UUID", () => {
  assert.equal(submissionKey(form([["submission", "6F9619FF-8B86-D011-B42D-00C04FC964FF"]])), "6f9619ff-8b86-d011-b42d-00c04fc964ff");
  assert.equal(submissionKey(form([["submission", "=HYPERLINK(1)"]])), "");
  assert.equal(submissionKey(form([])), "");
});

test("deadline closes the day after, in Slovak time", () => {
  assert.equal(isPastDeadline(null), false);
  assert.equal(isPastDeadline("2027-04-30", new Date("2027-04-30T21:59:00Z")), false); // 23:59 in Bratislava
  assert.equal(isPastDeadline("2027-04-30", new Date("2027-04-30T22:00:00Z")), true); // midnight in Bratislava
});

test("/admin may mark the respondent as a child; the guest form never does", () => {
  const fields: [string, string][] = [["name", "Ema Nováková"], ["attending", "yes"], ["guests", "2"], ["kid-1", "kid"], ["party", "Filip Novák"], ["kid-2", "kid"]];
  const admin = parseRsvp(form(fields));
  assert.ok(admin.ok);
  assert.deepEqual(admin.answer.kids, [true, true]);
  assert.equal(admin.values["kid-1"], "kid");
  const guest = parseRsvp(form(fields), { fullNames: true });
  assert.ok(guest.ok);
  assert.deepEqual(guest.answer.kids, [false, true]);
  assert.equal(guest.values["kid-1"], undefined);
  // Anything but "kid" stays an adult, and a no has nobody to flag.
  const adult = parseRsvp(form([["name", "Ema Nováková"], ["attending", "yes"], ["guests", "1"], ["kid-1", "adult"]]));
  assert.ok(adult.ok && adult.answer.kids[0] === false);
  const no = parseRsvp(form([["name", "Ema Nováková"], ["attending", "no"], ["kid-1", "kid"]]));
  assert.ok(no.ok && no.answer.kids.length === 0);
});
