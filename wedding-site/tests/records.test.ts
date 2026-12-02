import { test } from "node:test";
import assert from "node:assert/strict";
import {
  canSettle,
  fold,
  hasDietNote,
  looksLikeAllergy,
  looseAnswers,
  openPotential,
  parseBulk,
  parseInvite,
  peopleComing,
  repliesByDay,
  resolveGuests,
  reviewKey,
  settledWithoutInvite,
  stayUnits,
  summarize,
  toCsv,
  type Invite,
  type StoredAnswer,
} from "../src/lib/records.ts";

const answer = (over: Partial<StoredAnswer>): StoredAnswer => ({
  id: "a1",
  submittedAt: "2026-10-03T10:00:00.000Z",
  updatedAt: "2026-10-03T10:00:00.000Z",
  source: "web",
  inviteId: null,
  sheetPending: false,
  name: "Jana Nováková",
  attending: true,
  guests: 2,
  party: ["Jana Nováková", "Peter Novák"],
  kids: [false, true],
  diets: ["", ""],
  dietary: "",
  stay: "",
  message: "",
  excluded: [],
  standing: "",
  keptAt: null,
  ...over,
});
const invite = (over: Partial<Invite>): Invite => ({
  id: "i1",
  createdAt: "",
  updatedAt: "",
  household: "Novákovci",
  members: ["Jana Novakova"],
  expected: 3,
  side: "bride",
  group: "",
  contact: "",
  note: "",
  remindedAt: null,
  sheetPending: false,
  potential: false,
  potentialMembers: [],
  potentialSlots: 0,
  ...over,
});

test("fold ignores case, diacritics and extra spaces", () => {
  assert.equal(fold("  Ján   NOVÁK "), "jan novak");
});

test("answers link to invitations by name, unless assigned by hand", () => {
  const invites = [invite({}), invite({ id: "i2", household: "Kováčovci", members: ["Eva Kováčová"] })];
  const byName = resolveGuests([answer({})], invites);
  assert.equal(byName.inviteOf.a1, "i1");
  assert.equal(byName.how.a1, "name");
  const manual = resolveGuests([answer({ inviteId: "i2" })], invites);
  assert.equal(manual.inviteOf.a1, "i2");
  assert.equal(manual.how.a1, "manual");
  // A name on two invitations is ambiguous: no automatic link, both offered.
  const twice = resolveGuests([answer({})], [invite({}), invite({ id: "i3", members: ["Jana Nováková"] })]);
  assert.equal(twice.inviteOf.a1, undefined);
  assert.deepEqual(twice.suggestions.a1.map((s) => s.inviteId).sort(), ["i1", "i3"]);
  assert.equal(twice.reviews[0].kind, "ambiguous");
});

test("names in another order, without diacritics or with a title still link", () => {
  const invites = [invite({ members: ["Cyril Vzor", "Dana Vzorová"] })];
  for (const name of ["Vzor Cyril", "cyril vzor", "Ing. Cyril Vzor"]) {
    const g = resolveGuests([answer({ name, party: [name], guests: 1, kids: [false], diets: [""] })], invites);
    assert.equal(g.inviteOf.a1, "i1", name);
  }
  // Any guest named on the invitation links it, not only the respondent.
  const g = resolveGuests([answer({ name: "Emka", party: ["Emka", "Dana Vzorova"] })], invites);
  assert.equal(g.inviteOf.a1, "i1");
});

test("a known nickname with the surname links; a guess or the surname alone is only a suggestion", () => {
  const invites = [invite({ id: "u", household: "Ukážkovci", members: ["Hana Ukážková", "Gabriel Ukážka"] }), invite({ id: "o", household: "Iní", members: ["Ján Iný"] })];
  const solo = (name: string) => answer({ name, party: [name], guests: 1, kids: [false], diets: [""] });
  const nick = resolveGuests([solo("Hanka Ukazkova")], invites);
  assert.equal(nick.inviteOf.a1, "u");
  const guess = resolveGuests([solo("Hanna Ukážková")], invites);
  assert.equal(guess.inviteOf.a1, undefined, "never linked without a confirmation");
  assert.deepEqual(guess.suggestions.a1.map((s) => [s.inviteId, s.kind]), [["u", "similar"]]);
  assert.deepEqual(guess.reviews, [{ kind: "unlinked", answerId: "a1" }]);
  assert.equal(guess.invites.u.status, "waiting");
  const family = resolveGuests([solo("Rudolf Ukážka")], invites);
  assert.equal(family.inviteOf.a1, undefined);
  assert.equal(family.suggestions.a1[0].kind, "surname");
});

test("a one-word name never links alone, but rides on the person it came with", () => {
  const invites = [invite({ id: "k", household: "Kováčovci", members: ["Barbora Kováčová"], expected: 1 }), invite({ id: "h", household: "Hudcovci", members: ["Barbora Hudcová"], expected: 1 })];
  const alone = resolveGuests([answer({ name: "Barča", party: ["Barča"], guests: 1, kids: [false], diets: [""] })], invites);
  assert.equal(alone.inviteOf.a1, undefined);
  assert.equal(alone.reviews[0].kind, "unlinked");
  // Her partner isn't invited, but his surname tells which Barbora she is.
  const withPartner = resolveGuests([answer({ name: "Barča", party: ["Barča", "Peter Kováč"] })], invites);
  assert.equal(withPartner.inviteOf.a1, "k");
});

test("people on the invitation, on a free place, and extra", () => {
  const invites = [
    invite({ id: "i1", members: ["Ján Novák", "Barbora Nováková"], expected: 3 }),
    invite({ id: "i2", household: "Kováčovci", members: ["Eva Kováčová"], expected: 1 }),
  ];
  const party = ["Janko Novák", "Barča", "Lucia Malá", "Tomáš Veľký", "Eva Kováčová"];
  const a = answer({ name: party[0], party, guests: 5, kids: party.map(() => false), diets: party.map(() => ""), inviteId: "i1" });
  const g = resolveGuests([a], invites);
  assert.deepEqual(
    g.people.map((p) => [p.name, p.fit, p.alsoOn ?? null]),
    [
      ["Janko Novák", "listed", null],
      ["Barča", "listed", null],
      ["Lucia Malá", "slot", null],
      ["Tomáš Veľký", "extra", null],
      ["Eva Kováčová", "extra", "i2"],
    ],
  );
  const extra = g.reviews.find((r) => r.kind === "extra");
  assert.ok(extra && extra.kind === "extra");
  assert.equal(extra.inviteId, "i1");
  assert.deepEqual(extra.people.map((p) => p.name), ["Tomáš Veľký", "Eva Kováčová"]);
  assert.ok(!g.reviews.some((r) => r.kind === "over"), "the extra review already says it");
  assert.equal(extra.people[1].alsoOn, "i2");
});

test("the household label counts as a name on the invitation", () => {
  // Bulk entry „Ján Novák; 1“ makes an invitation named after its guest, with no names listed.
  const invites = [invite({ household: "Ján Novák", members: [], expected: 1 })];
  const a = answer({ name: "Eva Malá", party: ["Eva Malá", "Ján Novák"], kids: [false, false], diets: ["", ""] });
  const g = resolveGuests([a], invites);
  assert.equal(g.inviteOf.a1, "i1");
  assert.deepEqual(g.people.map((p) => [p.name, p.fit]), [["Eva Malá", "extra"], ["Ján Novák", "listed"]]);
});

test("without names on the invitation, everyone fills a place until it is full", () => {
  const invites = [invite({ members: [], expected: 2 })];
  const party = ["Jana Nováková", "Peter Novák", "Ema Nováková"];
  const a = answer({ party, guests: 3, kids: [false, false, true], diets: ["", "", ""], inviteId: "i1" });
  const g = resolveGuests([a], invites);
  assert.deepEqual(g.people.map((p) => p.fit), ["slot", "slot", "extra"]);
});

test("a household answering twice counts its people once, from the newer answer", () => {
  const invites = [invite({ expected: 2, members: ["Jana Nováková", "Peter Novák"] })];
  const older = answer({ id: "a1", diets: ["", ""], submittedAt: "2026-10-03T10:00:00.000Z" });
  const newer = answer({ id: "a2", name: "Peter Novák", party: ["Peter Novák", "Jana Novakova"], kids: [false, false], diets: ["bez laktózy", ""], submittedAt: "2026-10-04T10:00:00.000Z" });
  const g = resolveGuests([older, newer], invites);
  assert.equal(g.people.length, 2);
  assert.deepEqual(g.counted, { a1: 0, a2: 2 });
  assert.equal(g.invites.i1.coming, 2);
  assert.equal(g.people.find((p) => p.name === "Peter Novák")?.dietary, "bez laktózy");
  const dup = g.reviews.find((r) => r.kind === "duplicate");
  assert.ok(dup && dup.kind === "duplicate" && dup.answerIds.sort().join() === "a1,a2");
  const s = summarize([older, newer], invites, g);
  assert.equal(s.guests, 2);
  assert.equal(s.households, 1);
  assert.equal(s.sides.bride.coming, 2);
  // The chart ends at the same head count.
  assert.equal(repliesByDay([older, newer], new Date("2026-10-05T10:00:00Z"), g.counted).at(-1)?.people, 2);
});

test("a yes and a no on one invitation, or more people than invited, go to review", () => {
  const invites = [invite({ expected: 1, members: ["Jana Nováková", "Peter Novák"] })];
  const yes = answer({});
  const no = answer({ id: "a2", name: "Peter Novák", attending: false, guests: 0, party: [], kids: [], diets: [] });
  const g = resolveGuests([yes, no], invites);
  assert.deepEqual(g.reviews.map((r) => r.kind).sort(), ["conflict", "over"]);
  // Everyone who came is on the invitation, so only the count is over.
  assert.equal(g.invites.i1.status, "coming");
});

test("summary counts people, kids, waiting households and sides", () => {
  const invites = [invite({}), invite({ id: "i2", household: "Kováčovci", members: [], expected: 2, side: "groom" })];
  const s = summarize([answer({}), answer({ id: "a2", name: "Cudzí Hosť", attending: false, guests: 0, party: [], kids: [] })], invites);
  assert.equal(s.guests, 2);
  assert.equal(s.kids, 1);
  assert.equal(s.adults, 1);
  assert.equal(s.waitingHouseholds, 1);
  assert.equal(s.waitingPeople, 2);
  assert.deepEqual(s.sides.bride, { invited: 3, coming: 2, declined: 1, waiting: 0 });
  assert.deepEqual(s.sides.groom, { invited: 2, coming: 0, declined: 0, waiting: 2 });
  assert.equal(s.sides.none.declined, 1);
  assert.equal(s.unlinked, 1);
});

test("replies by day fill the gaps and keep a running total", () => {
  const days = repliesByDay(
    [answer({}), answer({ id: "a2", submittedAt: "2026-10-05T22:30:00.000Z", guests: 1, party: ["X Y"], kids: [false] })],
    new Date("2026-10-06T08:00:00Z"),
  );
  // 22:30 UTC on 5 Oct is already 6 Oct in Slovakia (summer time).
  assert.deepEqual(
    days.map((d) => [d.day, d.people]),
    [
      ["2026-10-03", 2],
      ["2026-10-04", 2],
      ["2026-10-05", 2],
      ["2026-10-06", 3],
    ],
  );
});

test("people coming: one row per person", () => {
  const people = peopleComing([answer({})], []);
  assert.deepEqual(
    people.map((p) => [p.name, p.kid]),
    [
      ["Jana Nováková", false],
      ["Peter Novák", true],
    ],
  );
});

test("summary counts the households and people interested in the guesthouse", () => {
  const s = summarize([answer({ stay: "yes" }), answer({ id: "a2", guests: 1, party: ["X Y"], kids: [false], diets: [""], stay: "no" }), answer({ id: "a3", attending: false, guests: 0, party: [], kids: [], diets: [], stay: "yes" })], []);
  assert.equal(s.stayHouseholds, 1);
  assert.equal(s.stayPeople, 2);
});

test("people coming: each person's own diet, or the household's text for an older answer", () => {
  const own = peopleComing([answer({ diets: ["", "bez laktózy"], dietary: "Peter Novák: bez laktózy" })], []);
  assert.deepEqual(own.map((p) => p.dietary), ["", "bez laktózy"]);
  const older = peopleComing([answer({ dietary: "obaja bez mäsa" })], []);
  assert.deepEqual(older.map((p) => p.dietary), ["obaja bez mäsa", "obaja bez mäsa"]);
});

test("CSV neutralises formulas and quotes separators", () => {
  const csv = toCsv([["=1+1", "a;b", 'say "hi"']]);
  assert.equal(csv, '﻿\'=1+1;"a;b";"say ""hi"""\r\n');
});

test("bulk entry reads counts and name lists", () => {
  const { items } = parseBulk("Novákovci; 4\nJán Kováč, Eva Kováčová\n\nx", "groom", "Rodina");
  assert.deepEqual(
    items.map((i) => [i.household, i.expected, i.members.length, i.side, i.group]),
    [
      ["Novákovci", 4, 0, "groom", "Rodina"],
      ["Ján Kováč", 2, 2, "groom", "Rodina"],
    ],
  );
});

test("bulk entry takes other separators and skips households already listed", () => {
  const { items, skipped } = parseBulk("Hruškovci - 3\nBielikovci (2)\nPeknovci\t5\nnovákovci; 2\nHruškovci; 3", "both", "", ["Novákovci"]);
  assert.deepEqual(items.map((i) => [i.household, i.expected]), [["Hruškovci", 3], ["Bielikovci", 2], ["Peknovci", 5]]);
  assert.deepEqual(skipped, ["novákovci", "Hruškovci"]);
});

test("the invite form drops repeated names and refuses fewer places than names", () => {
  const form = (members: string[], expected: string) => {
    const f = new FormData();
    f.set("household", "Novákovci");
    for (const m of members) f.append("member", m);
    f.set("expected", expected);
    f.set("side", "bride");
    return f;
  };
  const ok = parseInvite(form(["Ján Novák", "jan novak", " ", "Eva Nováková"], ""));
  assert.ok(ok.ok && ok.invite.members.length === 2 && ok.invite.expected === 2);
  const short = parseInvite(form(["Ján Novák", "Eva Nováková", "Ema Nováková"], "2"));
  assert.ok(!short.ok && short.errors.expected);
});

test("guesthouse interest comes from the household's newest answer, people counted once", () => {
  const invites = [invite({ expected: 2, contact: "+421 900 000 000" })];
  const older = answer({ stay: "no", submittedAt: "2026-10-01T10:00:00.000Z" });
  const newer = answer({ id: "a2", stay: "yes", submittedAt: "2026-10-02T10:00:00.000Z" });
  const units = stayUnits([older, newer], invites);
  assert.equal(units.length, 1);
  assert.deepEqual([units[0].stay, units[0].people, units[0].contact, units[0].label], ["yes", 2, "+421 900 000 000", "Novákovci"]);
});

test("allergy words are spotted for the kitchen, preferences are not", () => {
  assert.ok(looksLikeAllergy("Alergia na orechy"));
  assert.ok(looksLikeAllergy("bezlepková strava"));
  assert.ok(looksLikeAllergy("intolerancia laktózy"));
  assert.ok(!looksLikeAllergy("vegetarián"));
});

test("counting once never merges different people", () => {
  const solo = (over: Partial<StoredAnswer>) => answer({ guests: over.party?.length, kids: over.party?.map(() => false), diets: over.party?.map(() => ""), ...over });
  // Father and son in one answer.
  const family = resolveGuests([solo({ party: ["Ján Novák", "Ján Novák ml."] })], []);
  assert.equal(family.people.length, 2);
  // The same name twice in one answer: the guest counted them, so do we.
  const twice = resolveGuests([solo({ party: ["Jana Nováková", "Dieťa", "Dieťa"] })], []);
  assert.equal(twice.people.length, 3);
  assert.equal(twice.reviews.length, 0);
  // One-word names in two households without a guest list.
  const loose = resolveGuests([solo({ id: "a1", name: "Eva Malá", party: ["Eva Malá", "Jakub"] }), solo({ id: "a2", name: "Ida Veľká", party: ["Ida Veľká", "Jakub"] })], []);
  assert.equal(loose.people.length, 4);
  // „ml.“ in one answer and not in another is a different person.
  const gen = resolveGuests([solo({ id: "a1", name: "Ján Novák", party: ["Ján Novák"] }), solo({ id: "a2", name: "Ján Novák ml.", party: ["Ján Novák ml."] })], []);
  assert.equal(gen.people.length, 2);
});

test("someone named only in another person's older answer still counts", () => {
  const invites = [invite({ expected: 3 })];
  const older = answer({ id: "a1", party: ["Jana Nováková", "Peter Novák", "Ema Nováková"], guests: 3, kids: [false, false, true], diets: ["", "", ""], submittedAt: "2026-10-01T10:00:00.000Z" });
  // A different respondent: the newer answer doesn't replace Jana's, it only overlaps.
  const newer = answer({ id: "a2", name: "Peter Novák", party: ["Peter Novák", "Jana Nováková"], diets: ["", ""], kids: [false, false], submittedAt: "2026-10-02T10:00:00.000Z" });
  const g = resolveGuests([older, newer], invites);
  assert.deepEqual(g.counted, { a1: 1, a2: 2 });
  assert.equal(g.invites.i1.coming, 3);
  assert.deepEqual(g.superseded, {});
});

test("groups are counted like sides, with invites and answers left without a group apart", () => {
  const invites = [
    invite({}),
    invite({ id: "i2", household: "Kováčovci", members: [], expected: 2, side: "groom", group: "Rodina" }),
    invite({ id: "i3", household: "Hruškovci", members: [], expected: 1, side: "both", group: "Kamaráti" }),
  ];
  const answers = [answer({}), answer({ id: "a2", name: "Cudzí Hosť", attending: false, guests: 0, party: [], kids: [] })];
  const s = summarize(answers, invites);
  assert.deepEqual(
    s.groups.map((r) => [r.label, r.invited, r.coming, r.declined, r.waiting]),
    [
      ["Rodina", 2, 0, 0, 2],
      ["Kamaráti", 1, 0, 0, 1],
      ["Bez skupiny", 3, 2, 1, 0],
      ["Bez pozvánky", 0, 0, 1, 0],
    ],
  );
  assert.deepEqual(s.inviteStatus, { coming: 1, declined: 0, waiting: 2 });
  assert.equal(s.inviteStatus.coming + s.inviteStatus.declined + s.inviteStatus.waiting, s.invitedHouseholds);
  // Every person lands in exactly one group, as in exactly one side.
  const sum = (k: "coming" | "declined" | "waiting") => s.groups.reduce((n, r) => n + r[k], 0);
  const sideSum = (k: "coming" | "declined" | "waiting") => Object.values(s.sides).reduce((n, r) => n + r[k], 0);
  for (const k of ["coming", "declined", "waiting"] as const) assert.equal(sum(k), sideSum(k));
});

test("replies by day can be padded with empty days before the first reply", () => {
  const days = repliesByDay([answer({})], new Date("2026-10-04T08:00:00Z"), undefined, 5);
  assert.deepEqual(
    days.map((d) => [d.day, d.people]),
    [
      ["2026-09-30", 0],
      ["2026-10-01", 0],
      ["2026-10-02", 0],
      ["2026-10-03", 2],
      ["2026-10-04", 2],
    ],
  );
  assert.equal(repliesByDay([answer({})], new Date("2026-10-20T08:00:00Z"), undefined, 5).length, 18);
});

test("potential invitations and people stay out of the invited counts", () => {
  const invites = [
    // Two firm names, one potential name, one potential place without a name.
    invite({ members: ["Jana Nováková", "Peter Novák", "Ema Nováková"], expected: 4, potentialMembers: ["Ema Nováková"], potentialSlots: 1 }),
    // A whole potential invitation.
    invite({ id: "p", household: "Možnovci", members: [], expected: 3, side: "groom", group: "Rodina", potential: true }),
    // A plain place without a name counts as usual.
    invite({ id: "i2", household: "Kováčovci", members: ["Eva Kováčová"], expected: 2, side: "groom" }),
  ];
  const s = summarize([], invites);
  assert.equal(s.invitedHouseholds, 2);
  assert.equal(s.invitedPeople, 4);
  assert.equal(s.waitingHouseholds, 2);
  assert.equal(s.waitingPeople, 4);
  // Not yet invited households stay apart from the potential places on active invitations.
  assert.equal(s.uninvitedHouseholds, 1);
  assert.equal(s.uninvitedPeople, 3);
  assert.equal(s.potentialPeople, 2);
  assert.deepEqual(s.inviteStatus, { coming: 0, declined: 0, waiting: 2 });
  assert.deepEqual(s.sides.bride, { invited: 2, coming: 0, declined: 0, waiting: 2 });
  assert.deepEqual(s.sides.groom, { invited: 2, coming: 0, declined: 0, waiting: 2 });
  assert.equal(s.groups.find((r) => r.label === "Rodina"), undefined);
});

test("a potential name on an active invitation counts once they reply; one who doesn't is not declined", () => {
  const invites = [invite({ members: ["Jana Nováková", "Peter Novák", "Ema Nováková"], expected: 3, potentialMembers: ["Ema Nováková"] })];
  const all = answer({ party: ["Jana Nováková", "Peter Novák", "Ema Nováková"], guests: 3, kids: [false, false, false], diets: ["", "", ""] });
  const s = summarize([all], invites);
  assert.equal(s.guests, 3);
  assert.equal(s.invitedPeople, 3);
  assert.equal(s.potentialPeople, 0);
  assert.deepEqual(s.sides.bride, { invited: 3, coming: 3, declined: 0, waiting: 0 });
  const firm = summarize([answer({})], invites);
  assert.equal(firm.invitedPeople, 2);
  // They answered without Ema: she is no longer potential, and not declined either.
  assert.equal(firm.potentialPeople, 0);
  assert.deepEqual(firm.sides.bride, { invited: 2, coming: 2, declined: 0, waiting: 0 });
  assert.equal(resolveGuests([all], invites).reviews.length, 0);
});

test("someone in a potential place without a name waits for confirmation", () => {
  // Two names, one sure place without a name, one potential place.
  const invites = [invite({ members: ["Jana Nováková", "Peter Novák"], expected: 4, potentialSlots: 1 })];
  const party = ["Jana Nováková", "Peter Novák", "Ema Nováková", "Ivan Cudzí"];
  const a = answer({ party, guests: 4, kids: party.map(() => false), diets: party.map(() => "") });
  const g = resolveGuests([a], invites);
  assert.deepEqual(g.people.map((p) => p.name), ["Jana Nováková", "Peter Novák", "Ema Nováková"]);
  assert.deepEqual(g.pending.map((p) => [p.name, p.fit, p.pending]), [["Ivan Cudzí", "maybe", "place"]]);
  assert.equal(g.counted[a.id], 3);
  assert.deepEqual(g.reviews, [{ kind: "potentialPlace", inviteId: "i1", people: [{ name: "Ivan Cudzí", answerId: "a1" }] }]);
  const s = summarize([a], invites, g);
  assert.equal(s.guests, 3);
  assert.equal(s.invitedPeople, 3);
  assert.equal(s.potentialPeople, 1);
  // Confirmed: the name joins the invitation and the potential place becomes a sure one.
  const confirmed = [invite({ members: ["Jana Nováková", "Peter Novák", "Ivan Cudzí"], expected: 4, potentialSlots: 0 })];
  const after = summarize([a], confirmed);
  assert.deepEqual([after.guests, after.invitedPeople, after.potentialPeople, after.reviews], [4, 4, 0, 0]);
});

test("a reply to a potential invitation counts only once it is moved to the active ones", () => {
  const invites = [invite({ id: "p", household: "Možnovci", members: ["Jana Nováková"], expected: 2, potential: true })];
  const g = resolveGuests([answer({})], invites);
  assert.equal(g.people.length, 0);
  assert.equal(g.pending.length, 2);
  assert.deepEqual(g.reviews, [{ kind: "potentialInvite", inviteId: "p", answerIds: ["a1"], people: ["Jana Nováková", "Peter Novák"] }]);
  const s = summarize([answer({})], invites, g);
  assert.deepEqual([s.guests, s.invitedPeople, s.potentialPeople, s.uninvitedPeople, s.uninvitedHouseholds], [0, 0, 0, 2, 1]);
  assert.equal(s.sides.bride.coming, 0);
  const moved = summarize([answer({})], [{ ...invites[0], potential: false }]);
  assert.deepEqual([moved.guests, moved.invitedPeople, moved.potentialPeople, moved.uninvitedPeople, moved.uninvitedHouseholds, moved.reviews], [2, 2, 0, 0, 0, 0]);
});

test("the invite form reads potential names, places and the whole invitation", () => {
  const form = (fields: [string, string][]) => {
    const f = new FormData();
    f.set("household", "Novákovci");
    f.set("side", "bride");
    for (const [k, v] of fields) f.append(k, v);
    return f;
  };
  const ok = parseInvite(form([["member", "Ján Novák"], ["member", "Eva Nováková"], ["potentialMember", "eva novakova"], ["potentialMember", "Cudzí"], ["expected", "4"], ["potentialSlots", "1"]]));
  assert.ok(ok.ok);
  assert.deepEqual([ok.invite.potential, ok.invite.potentialMembers, ok.invite.potentialSlots], [false, ["Eva Nováková"], 1]);
  const tooMany = parseInvite(form([["member", "Ján Novák"], ["expected", "2"], ["potentialSlots", "2"]]));
  assert.ok(!tooMany.ok && tooMany.errors.potentialSlots);
  const nobodyFirm = parseInvite(form([["member", "Ján Novák"], ["potentialMember", "Ján Novák"], ["expected", "1"]]));
  assert.ok(!nobodyFirm.ok && nobodyFirm.errors.potentialSlots);
  const whole = parseInvite(form([["member", "Ján Novák"], ["potentialMember", "Ján Novák"], ["expected", "1"], ["potential", "1"]]));
  assert.ok(whole.ok && whole.invite.potential);
});

// ---- Settling invites and answers (planning/INVITES-ANSWERS-REVIEW.md) ----

/** An answer whose `party` decides the rest: one adult per name unless `kids` says otherwise. */
const reply = (over: Partial<StoredAnswer> & { party?: string[] }): StoredAnswer => {
  const party = over.attending === false ? [] : (over.party ?? [over.name ?? "Jana Nováková"]);
  return answer({ guests: party.length, kids: party.map(() => false), diets: party.map(() => ""), ...over, party });
};
const at = (day: number) => `2026-10-${String(day).padStart(2, "0")}T10:00:00.000Z`;

test("1: a newer answer from the same person replaces the older one, a no included", () => {
  const invites = [invite({ household: "Zmenení", members: ["Klára Zmenená", "Ivan Zmenený"], expected: 2 })];
  const yes = reply({ id: "a1", name: "Klára Zmenená", party: ["Klára Zmenená", "Ivan Zmenený"], submittedAt: at(1), updatedAt: at(1) });
  const no = reply({ id: "a2", name: "Klára Zmenená", attending: false, submittedAt: at(5), updatedAt: at(5) });
  const g = resolveGuests([yes, no], invites);
  assert.deepEqual(g.superseded, { a1: "a2" });
  assert.deepEqual([g.people.length, g.counted.a1, g.invites.i1.status, g.invites.i1.coming], [0, 0, "declined", 0]);
  assert.deepEqual(g.invites.i1.answerIds.sort(), ["a1", "a2"], "the old row stays");
  assert.deepEqual(g.reviews, [], "no conflict with an answer that no longer counts");
  const s = summarize([yes, no], invites, g);
  assert.deepEqual([s.guests, s.declinedHouseholds, s.declinedAnswers], [0, 1, 1]);
});

test("1: a correction that leaves someone out counts only the newer answer", () => {
  const invites = [invite({ household: "Opakovaní", members: ["Lenka Opakovaná", "Rudo Opakovaný"], expected: 3 })];
  const first = reply({ id: "a1", name: "Lenka Opakovaná", party: ["Lenka Opakovaná", "Rudo Opakovaný", "Filip"], submittedAt: at(1), updatedAt: at(1) });
  const again = reply({ id: "a2", name: "Lenka Opakovaná", party: ["Lenka Opakovaná", "Filip"], message: "Rudo nakoniec nepríde.", submittedAt: at(3), updatedAt: at(3) });
  const g = resolveGuests([first, again], invites);
  assert.deepEqual(g.people.map((p) => p.name), ["Lenka Opakovaná", "Filip"]);
  assert.deepEqual(g.superseded, { a1: "a2" });
  assert.deepEqual(g.reviews, []);
});

test("1: a replaced answer restored by hand counts again until a newer one comes", () => {
  const invites = [invite({ household: "Zmenení", members: ["Klára Zmenená", "Ivan Zmenený"], expected: 2 })];
  const no = reply({ id: "a2", name: "Klára Zmenená", attending: false, submittedAt: at(5), updatedAt: at(5) });
  // „Vrátiť“ on the older yes (at day 6): the no from day 5 no longer replaces it.
  const kept = reply({ id: "a1", name: "Klára Zmenená", party: ["Klára Zmenená", "Ivan Zmenený"], submittedAt: at(1), updatedAt: at(6), standing: "keep", keptAt: at(6) });
  const g = resolveGuests([kept, no], invites);
  assert.deepEqual(g.superseded, {});
  assert.equal(g.invites.i1.coming, 2);
  assert.deepEqual(g.reviews.map((r) => r.kind), ["conflict"], "Klára said both: the couple decides");
  // A third answer from Klára, sent after the restore, replaces both.
  const third = reply({ id: "a3", name: "Klára Zmenená", party: ["Klára Zmenená"], submittedAt: at(8), updatedAt: at(8) });
  const later = resolveGuests([kept, no, third], invites);
  assert.deepEqual(later.superseded, { a1: "a3", a2: "a3" });
  assert.deepEqual(later.people.map((p) => p.name), ["Klára Zmenená"]);
  // Editing the kept answer afterwards (a note, another invitation) doesn't bring it back.
  const edited = resolveGuests([{ ...kept, updatedAt: at(9) }, no, third], invites);
  assert.deepEqual(edited.superseded, { a1: "a3", a2: "a3" });
  // „Ponechať túto“ on the yes: the no is set aside by hand.
  const chosen = resolveGuests([kept, { ...no, standing: "replaced" }], invites);
  assert.deepEqual([chosen.superseded, chosen.invites.i1.coming, chosen.reviews], [{ a2: "" }, 2, []]);
});

test("1, 4: answers from different people stay separate; a split household is no conflict", () => {
  const invites = [invite({ household: "Rozdelení", members: ["Ida Rozdelená", "Jozef Rozdelený"], expected: 2 })];
  const ida = reply({ id: "a1", name: "Ida Rozdelená", submittedAt: at(1) });
  const jozef = reply({ id: "a2", name: "Jozef Rozdelený", attending: false, message: "Ja mám v ten deň službu.", submittedAt: at(2) });
  const g = resolveGuests([ida, jozef], invites);
  assert.deepEqual(g.superseded, {});
  assert.deepEqual([g.invites.i1.status, g.invites.i1.coming], ["coming", 1]);
  assert.deepEqual(g.reviews, []);
  // A no from someone the other answer brings along is still a conflict.
  const both = reply({ id: "a1", name: "Ida Rozdelená", party: ["Ida Rozdelená", "Jozef Rozdelený"], submittedAt: at(1) });
  assert.deepEqual(resolveGuests([both, jozef], invites).reviews.map((r) => r.kind), ["conflict"]);
});

test("2: a one-word name in two answers of one invitation counts once, and is never offered as extra", () => {
  const invites = [invite({ household: "Malí", members: ["Lenka Malá", "Peter Malý"], expected: 3 })];
  const lenka = reply({ id: "a1", name: "Lenka Malá", party: ["Lenka Malá", "Filip"], submittedAt: at(1) });
  const peter = reply({ id: "a2", name: "Peter Malý", party: ["Peter Malý", "Filipko"], submittedAt: at(2) });
  const g = resolveGuests([lenka, peter], invites);
  assert.deepEqual(g.people.map((p) => p.name).sort(), ["Filipko", "Lenka Malá", "Peter Malý"]);
  assert.equal(g.invites.i1.coming, 3);
  assert.ok(!g.reviews.some((r) => r.kind === "extra"));
  const dup = g.reviews.find((r) => r.kind === "duplicate");
  assert.ok(dup && dup.kind === "duplicate" && dup.people.join() === "Filip", "the couple sees the merge");
  // „Filip“ and „Filip Malý“ are one person inside one household too.
  const full = reply({ id: "a2", name: "Peter Malý", party: ["Peter Malý", "Filip Malý"], submittedAt: at(2) });
  assert.equal(resolveGuests([lenka, full], invites).people.length, 3);
});

test("3: someone counted on their own invitation isn't counted again on another", () => {
  const invites = [
    invite({ id: "n", household: "Novákovci", members: ["Jana Nováková"], expected: 1 }),
    invite({ id: "e", household: "Iná Ema", members: ["Ema Iná"], expected: 1 }),
  ];
  const ema = reply({ id: "a1", name: "Ema Iná", submittedAt: at(1) });
  const jana = reply({ id: "a2", name: "Jana Nováková", party: ["Jana Nováková", "Ema Iná"], submittedAt: at(2) });
  const g = resolveGuests([ema, jana], invites);
  assert.equal(g.inviteOf.a2, "n", "linked to the respondent's own invitation (finding 9)");
  assert.deepEqual(g.people.map((p) => [p.name, p.inviteId]), [["Jana Nováková", "n"], ["Ema Iná", "e"]]);
  assert.deepEqual(g.dropped.map((p) => [p.name, p.dropped, p.alsoOn]), [["Ema Iná", "elsewhere", "e"]]);
  assert.deepEqual(g.counted, { a1: 1, a2: 1 });
  assert.deepEqual(g.reviews, [], "nothing extra to add");
  assert.equal(summarize([ema, jana], invites, g).guests, 2);
  // While her own invitation is potential she waits there, so she still counts here (and is flagged).
  const potential = resolveGuests([ema, jana], [invites[0], { ...invites[1], potential: true }]);
  assert.deepEqual(potential.people.map((p) => p.name), ["Jana Nováková", "Ema Iná"]);
  assert.ok(potential.reviews.some((r) => r.kind === "extra"));
});

test("9: an answer spanning invitations links to the respondent's, else says so", () => {
  const invites = [
    invite({ id: "n", household: "Novákovci", members: ["Jana Nováková"], expected: 1 }),
    invite({ id: "e", household: "Iná Ema", members: ["Ema Iná"], expected: 1 }),
  ];
  // Ema hasn't answered: her invitation keeps waiting and she is flagged on Jana's.
  const jana = reply({ id: "a1", name: "Jana Nováková", party: ["Jana Nováková", "Ema Iná"] });
  const g = resolveGuests([jana], invites);
  assert.deepEqual([g.inviteOf.a1, g.how.a1, g.invites.e.status], ["n", "name", "waiting"]);
  const extra = g.reviews.find((r) => r.kind === "extra");
  assert.ok(extra && extra.kind === "extra" && extra.people[0].alsoOn === "e");
  // The respondent's own name is on neither: its own kind, not „the same name“.
  const unclear = reply({ id: "a2", name: "Teta", party: ["Teta", "Jana Nováková", "Ema Iná"] });
  assert.deepEqual(resolveGuests([unclear], invites).reviews, [{ kind: "spans", answerId: "a2" }]);
  // One name on two invitations stays ambiguous.
  const twice = [...invites, invite({ id: "x", household: "Iní Novákovci", members: ["Jana Nováková"], expected: 1 })];
  assert.deepEqual(resolveGuests([jana], twice).reviews.map((r) => r.kind), ["ambiguous"]);
});

test("4: a review marked as settled stays settled until its answers change", () => {
  const invites = [invite({ expected: 1, members: ["Jana Nováková", "Peter Novák"] })];
  const yes = reply({ id: "a1", name: "Jana Nováková", party: ["Jana Nováková", "Peter Novák"], updatedAt: at(1) });
  const no = reply({ id: "a2", name: "Peter Novák", attending: false, updatedAt: at(2) });
  const g = resolveGuests([yes, no], invites);
  assert.deepEqual(g.reviews.map((r) => r.kind).sort(), ["conflict", "over"]);
  const settled = Object.fromEntries(g.reviews.map((r) => [reviewKey(r), g.stamps[reviewKey(r)]]));
  const done = resolveGuests([yes, no], invites, settled);
  assert.deepEqual([done.reviews, done.settled.map((r) => r.kind).sort()], [[], ["conflict", "over"]]);
  assert.equal(summarize([yes, no], invites, done).reviews, 0);
  // Peter edits his answer: both come back.
  const edited = resolveGuests([yes, { ...no, updatedAt: at(4) }], invites, settled);
  assert.deepEqual(edited.reviews.map((r) => r.kind).sort(), ["conflict", "over"]);
  // Extra people, links and potential replies are settled by acting on them, not by a mark.
  const byId = new Map([yes, no].map((a) => [a.id, a]));
  assert.ok(!canSettle({ kind: "extra", inviteId: "i1", coming: 2, expected: 1, people: [] }, byId));
});

test("5: a person the couple doesn't count leaves every count, reversibly", () => {
  const invites = [invite({ members: ["Jana Nováková"], expected: 1 })];
  const plusOne = reply({ id: "a1", name: "Jana Nováková", party: ["Jana Nováková", "Tom Navyše"] });
  assert.deepEqual(resolveGuests([plusOne], invites).reviews.map((r) => r.kind), ["extra"]);
  const g = resolveGuests([{ ...plusOne, excluded: ["Tom Navyše"] }], invites);
  assert.deepEqual([g.people.map((p) => p.name), g.dropped.map((p) => [p.name, p.dropped]), g.counted.a1], [["Jana Nováková"], [["Tom Navyše", "excluded"]], 1]);
  assert.deepEqual(g.reviews, []);
  // A potential place without a name: refusing the +1 settles it too.
  const maybe = [invite({ members: ["Jana Nováková"], expected: 2, potentialSlots: 1 })];
  assert.deepEqual(resolveGuests([plusOne], maybe).reviews.map((r) => r.kind), ["potentialPlace"]);
  const refused = resolveGuests([{ ...plusOne, excluded: ["Tom Navyše"] }], maybe);
  assert.deepEqual([refused.reviews, refused.pending], [[], []]);
});

test("6: a potential invitation that said no raises nothing and leaves the potential ones", () => {
  const invites = [invite({ id: "p", household: "Vzdialení", members: ["Rita Vzdialená"], expected: 2, potential: true })];
  const no = reply({ id: "a1", name: "Rita Vzdialená", attending: false });
  const g = resolveGuests([no], invites);
  assert.deepEqual([g.reviews, g.invites.p.status], [[], "declined"]);
  assert.equal(openPotential(invites[0], g.invites.p), 0);
  const s = summarize([no], invites, g);
  assert.deepEqual([s.uninvitedHouseholds, s.uninvitedPeople, s.potentialPeople, s.invitedHouseholds, s.declinedHouseholds], [0, 0, 0, 0, 0]);
  // A yes among them still waits for „Presunúť medzi aktívne“.
  const yes = reply({ id: "a2", name: "Rita Vzdialená", party: ["Rita Vzdialená"], submittedAt: at(9) });
  assert.deepEqual(resolveGuests([no, yes], invites).reviews.map((r) => r.kind), ["potentialInvite"]);
});

test("7: a no from someone not on the list can be noted and leaves the list to look at", () => {
  const invites = [invite({})];
  const stranger = reply({ id: "a1", name: "Neznámy Odmietajúci", attending: false });
  const g = resolveGuests([stranger], invites);
  const [r] = g.reviews;
  assert.equal(r.kind, "unlinked");
  assert.ok(canSettle(r, new Map([[stranger.id, stranger]])));
  const noted = resolveGuests([stranger], invites, { [reviewKey(r)]: g.stamps[reviewKey(r)] });
  assert.deepEqual([noted.reviews, looseAnswers([stranger], noted)], [[], []]);
  assert.equal(summarize([stranger], invites, noted).unlinked, 0);
  // A yes without an invitation can't be noted away: someone would be counted unchecked.
  const coming = reply({ id: "a2", name: "Neznámy Hosť" });
  assert.ok(!canSettle({ kind: "unlinked", answerId: "a2" }, new Map([[coming.id, coming]])));
});

test("8: once an active invitation has answered, its unused potential names and places leave the potential count", () => {
  const invites = [
    invite({ id: "p1", household: "Partnerka", members: ["Eva Možná", "Tom Možný"], expected: 2, potentialMembers: ["Tom Možný"] }),
    invite({ id: "p2", household: "Plus jeden", members: ["Ivan Sám"], expected: 2, potentialSlots: 1 }),
    invite({ id: "p3", household: "Odmietnutí", members: ["Oto Nie", "Ola Možná"], expected: 2, potentialMembers: ["Ola Možná"] }),
  ];
  assert.equal(summarize([], invites).potentialPeople, 3);
  const answers = [reply({ id: "a1", name: "Eva Možná" }), reply({ id: "a2", name: "Ivan Sám" }), reply({ id: "a3", name: "Oto Nie", attending: false })];
  const s = summarize(answers, invites);
  assert.deepEqual([s.potentialPeople, s.uninvitedPeople, s.invitedPeople, s.guests], [0, 0, 3, 2]);
});

test("the review's seed: every count reads one result", () => {
  const invites = [
    invite({ id: "z", household: "Zmenení", members: ["Klára Zmenená", "Ivan Zmenený"], expected: 2 }),
    invite({ id: "o", household: "Opakovaní", members: ["Lenka Opakovaná", "Rudo Opakovaný"], expected: 3 }),
    invite({ id: "r", household: "Rozdelení", members: ["Ida Rozdelená", "Jozef Rozdelený"], expected: 2 }),
    invite({ id: "n", household: "Novákovci", members: ["Jana Nováková"], expected: 1 }),
    invite({ id: "e", household: "Iná Ema", members: ["Ema Iná"], expected: 1 }),
  ];
  const answers = [
    reply({ id: "z1", name: "Klára Zmenená", party: ["Klára Zmenená", "Ivan Zmenený"], submittedAt: at(1) }),
    reply({ id: "z2", name: "Klára Zmenená", attending: false, submittedAt: at(4) }),
    reply({ id: "o1", name: "Lenka Opakovaná", party: ["Lenka Opakovaná", "Rudo Opakovaný", "Filip"], submittedAt: at(1) }),
    reply({ id: "o2", name: "Lenka Opakovaná", party: ["Lenka Opakovaná", "Filip"], submittedAt: at(3) }),
    reply({ id: "r1", name: "Ida Rozdelená", submittedAt: at(2) }),
    reply({ id: "r2", name: "Jozef Rozdelený", attending: false, submittedAt: at(2) }),
    reply({ id: "e1", name: "Ema Iná", submittedAt: at(2) }),
    reply({ id: "n1", name: "Jana Nováková", party: ["Jana Nováková", "Ema Iná"], submittedAt: at(3) }),
  ];
  const g = resolveGuests(answers, invites);
  const s = summarize(answers, invites, g);
  assert.equal(g.people.length, 5, "Lenka, Filip, Ida, Ema, Jana");
  assert.equal(s.guests, g.people.length);
  assert.equal(repliesByDay(answers, new Date(at(6)), g.counted).at(-1)?.people, s.guests);
  assert.equal(stayUnits(answers, invites, g).reduce((n, u) => n + u.people, 0), s.guests);
  assert.deepEqual(g.reviews, []);
});

test("settled reviews without an invitation are kept per answer, to be undone on the answers screen", () => {
  const invites = [invite({})];
  const stranger = reply({ id: "a1", name: "Neznámy Odmietajúci", attending: false });
  // Two answers without an invitation naming the same guest: a duplicate with no invitation.
  const first = reply({ id: "a2", name: "Karol Cudzí", party: ["Karol Cudzí", "Mária Cudzia"], submittedAt: at(2) });
  const second = reply({ id: "a3", name: "Mária Cudzia", party: ["Mária Cudzia"], submittedAt: at(3) });
  const linked = reply({ id: "a4", name: "Jana Nováková", party: ["Jana Nováková", "Peter Novák"], submittedAt: at(4) });
  const twice = reply({ id: "a5", name: "Peter Novák", party: ["Peter Novák"], submittedAt: at(5), inviteId: "i1" });
  const all = [stranger, first, second, linked, twice];
  const g = resolveGuests(all, invites);
  const settled = Object.fromEntries(g.reviews.filter((r) => canSettle(r, new Map(all.map((a) => [a.id, a])))).map((r) => [reviewKey(r), g.stamps[reviewKey(r)]]));
  const done = resolveGuests(all, invites, settled);
  const kinds = (rs: { kind: string }[] = []) => rs.map((r) => r.kind);
  const loose = settledWithoutInvite(done);
  assert.deepEqual([kinds(loose.get("a1")), kinds(loose.get("a2")), kinds(loose.get("a3"))], [["unlinked"], ["duplicate"], ["duplicate"]]);
  // One on an invitation is undone in the invitation's details, not here.
  assert.ok(done.settled.some((r) => r.kind === "duplicate" && r.inviteId === "i1"));
  assert.deepEqual([loose.has("a4"), loose.has("a5")], [false, false]);
});

test("the diet filter counts only notes that say something", () => {
  const nothing = answer({ diets: ["nič", "-"], dietary: "Jana Nováková: nič\nPeter Novák: -" });
  const some = answer({ diets: ["žiadne alergie", "bezlepková"], dietary: "Jana Nováková: žiadne alergie\nPeter Novák: bezlepková" });
  const older = answer({ diets: ["", ""], dietary: "žiadne" });
  const olderNoted = answer({ diets: ["", ""], dietary: "vegetariánka" });
  const no = answer({ attending: false, guests: 0, party: [], kids: [], diets: [], dietary: "bezlepková" });
  assert.deepEqual([nothing, some, older, olderNoted, no].map(hasDietNote), [false, true, false, true, false]);
});

test("review keys stay as stored in the settled table", () => {
  const keys = [
    { kind: "unlinked", answerId: "a1" },
    { kind: "ambiguous", answerId: "a1" },
    { kind: "spans", answerId: "a1" },
    { kind: "duplicate", inviteId: null, answerIds: ["b2", "a1"], people: [] },
    { kind: "conflict", inviteId: "i1", answerIds: ["a1"] },
    { kind: "over", inviteId: "i1", coming: 3, expected: 2 },
    { kind: "extra", inviteId: "i1", coming: 3, expected: 2, people: [] },
    { kind: "potentialInvite", inviteId: "i1", answerIds: ["a1"], people: [] },
    { kind: "potentialPlace", inviteId: "i1", people: [] },
  ].map((r) => reviewKey(r as Parameters<typeof reviewKey>[0]));
  assert.deepEqual(keys, ["u-a1", "a-a1", "s-a1", "d-a1-b2", "c-i1", "o-i1", "x-i1", "pi-i1", "pp-i1"]);
});

test("review stamps stay as stored in the settled table", () => {
  const invites = [invite({ expected: 1, members: ["Jana Nováková", "Peter Novák"] })];
  const yes = reply({ id: "a1", name: "Jana Nováková", party: ["Jana Nováková", "Peter Novák"], updatedAt: at(1) });
  const no = reply({ id: "a2", name: "Peter Novák", attending: false, updatedAt: at(2) });
  const stranger = reply({ id: "a3", name: "Neznámy Odmietajúci", attending: false, updatedAt: at(3) });
  const g = resolveGuests([yes, no, stranger], invites);
  assert.deepEqual(g.stamps, {
    "c-i1": `a1@${at(1)},a2@${at(2)}`,
    "o-i1": `a1@${at(1)},a2@${at(2)}|2/1`,
    "u-a3": `a3@${at(3)}`,
  });
});

test("guesthouse interest: one „áno“ on an invitation counts everyone on it, a newer blank answer included", () => {
  const invites = [invite({ members: ["Jana Nováková", "Peter Novák"], expected: 2 })];
  const jana = reply({ id: "a1", name: "Jana Nováková", stay: "yes", submittedAt: at(1) });
  const peter = reply({ id: "a2", name: "Peter Novák", stay: "", submittedAt: at(2) });
  const units = stayUnits([jana, peter], invites);
  assert.deepEqual(units.map((u) => [u.stay, u.people]), [["yes", 2]]);
  const s = summarize([jana, peter], invites);
  assert.deepEqual([s.stayHouseholds, s.stayPeople], [1, 2]);
  // A replaced „áno“ no longer asks.
  const changed = reply({ id: "a3", name: "Jana Nováková", stay: "no", submittedAt: at(3) });
  assert.deepEqual(stayUnits([jana, peter, changed], invites).map((u) => u.stay), ["no"]);
});
