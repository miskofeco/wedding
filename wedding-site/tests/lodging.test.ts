import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { resolveGuests, type Invite, type StoredAnswer } from "../src/lib/records.ts";
import { resolveLodging, summarizeLodging, type LodgingRow } from "../src/lib/lodging.ts";

const dir = mkdtempSync(join(tmpdir(), "svadba-lodging-"));
process.env.LOCAL_DATABASE_URL = `file:${join(dir, "test.db")}`;
delete process.env.RSVP_SHEET_URL;
delete process.env.RSVP_SHEET_SECRET;
const { listLodging, writeLodging } = await import("../src/lib/lodging-store.ts");
const { db } = await import("../src/lib/db.ts");

test.after(async () => {
  (await db()).close();
  rmSync(dir, { recursive: true, force: true });
});

const A1 = "00000000-0000-4000-8000-000000000001";
const A2 = "00000000-0000-4000-8000-000000000002";
const A3 = "00000000-0000-4000-8000-000000000003";
const INV = "00000000-0000-4000-8000-0000000000aa";

const answer = (id: string, party: string[], stay: StoredAnswer["stay"], submittedAt = "2026-11-01T10:00:00.000Z"): StoredAnswer => ({
  id,
  submittedAt,
  updatedAt: submittedAt,
  source: "web",
  inviteId: null,
  sheetPending: false,
  name: party[0],
  attending: true,
  guests: party.length,
  party,
  kids: party.map((_, i) => i === 2),
  diets: party.map(() => ""),
  dietary: "",
  stay,
  message: "",
  excluded: [],
  standing: "",
  keptAt: null,
});

const row = (r: Partial<LodgingRow> & Pick<LodgingRow, "id" | "name">): LodgingRow => ({
  answerId: null,
  inviteId: null,
  household: "",
  listed: true,
  place: "",
  placeNote: "",
  payer: "",
  updatedAt: "2026-11-02T10:00:00.000Z",
  ...r,
});

const lodging = (answers: StoredAnswer[], rows: LodgingRow[], invites: Invite[] = []) =>
  resolveLodging(resolveGuests(answers, invites).people, answers, rows);

test("everyone in a household that asked for a room is on the list, others can be added", () => {
  const l = lodging([answer(A1, ["Testová Anna", "Testový Boris"], "yes"), answer(A2, ["Skúšobný Cyril"], "no")], []);
  assert.deepEqual(l.staying.map((s) => [s.name, s.source, s.place, s.payer]), [
    ["Testová Anna", "rsvp", "", ""],
    ["Testový Boris", "rsvp", "", ""],
  ]);
  assert.deepEqual(l.candidates.map((p) => p.name), ["Skúšobný Cyril"]);
});

test("a removed guest stays removed, an added one stays added, whatever the RSVP says", () => {
  const l = lodging(
    [answer(A1, ["Testová Anna", "Testový Boris"], "yes"), answer(A2, ["Skúšobný Cyril"], "no")],
    [row({ id: "r1", answerId: A1, name: "Testový Boris", listed: false }), row({ id: "r2", answerId: A2, name: "Skúšobný Cyril", place: "zlatnik", payer: "us" })],
  );
  assert.deepEqual(l.staying.map((s) => [s.name, s.source, s.place, s.payer]).sort(), [
    ["Skúšobný Cyril", "added", "zlatnik", "us"],
    ["Testová Anna", "rsvp", "", ""],
  ]);
  assert.deepEqual(l.candidates.map((p) => p.name), ["Testový Boris"]);
});

test("a re-sent answer with the party reordered keeps each person's place", () => {
  const rows = [row({ id: "r1", answerId: A1, name: "Testový Boris", place: "hlinne", payer: "guest" })];
  const l = lodging([answer(A1, ["Testový Boris", "Testová Anna"], "yes")], rows);
  const boris = l.staying.find((s) => s.name === "Testový Boris");
  const anna = l.staying.find((s) => s.name === "Testová Anna");
  assert.deepEqual([boris?.place, boris?.payer, boris?.rowId], ["hlinne", "guest", "r1"]);
  assert.deepEqual([anna?.place, anna?.rowId], ["", null]);
});

test("when a newer answer on the same invitation counts the person, the decision follows them", () => {
  const invite: Invite = {
    id: INV,
    createdAt: "2026-10-01T10:00:00.000Z",
    updatedAt: "2026-10-01T10:00:00.000Z",
    household: "Testovci",
    members: ["Testová Anna", "Testový Boris"],
    expected: 2,
    side: "both",
    group: "",
    contact: "",
    note: "",
    remindedAt: null,
    sheetPending: false,
    potential: false,
    potentialMembers: [],
    potentialSlots: 0,
  } as Invite;
  const older = answer(A1, ["Testová Anna", "Testový Boris"], "yes", "2026-11-01T10:00:00.000Z");
  const newer = answer(A2, ["Testový Boris"], "yes", "2026-11-05T10:00:00.000Z");
  const rows = [row({ id: "r1", answerId: A1, inviteId: INV, name: "Testový Boris", place: "zlatnik" })];
  const l = lodging([older, newer], rows, [invite]);
  const boris = l.staying.filter((s) => s.name === "Testový Boris");
  assert.equal(boris.length, 1);
  assert.equal(boris[0].place, "zlatnik");
  assert.equal(l.stale.length, 0);
});

test("a decision about someone no longer coming is reported, not counted", () => {
  const l = lodging([answer(A1, ["Testová Anna"], "yes")], [row({ id: "r1", answerId: A3, name: "Skúšobná Dana", place: "hlinne" })]);
  assert.deepEqual(l.staying.map((s) => s.name), ["Testová Anna"]);
  assert.deepEqual(l.stale.map((r) => r.name), ["Skúšobná Dana"]);
});

test("people typed in by name are listed under their household and summarized with the rest", () => {
  const l = lodging(
    [answer(A1, ["Testová Anna", "Testový Boris", "Testové Dieťa"], "yes")],
    [
      row({ id: "r1", answerId: A1, name: "Testová Anna", place: "hlinne", payer: "us" }),
      row({ id: "m1", name: "Hudobník Jeden", household: "Kapela", place: "other", payer: "us" }),
      row({ id: "m2", name: "Hudobník Dva", household: "Kapela", place: "other", placeNote: "Hotel", payer: "guest" }),
    ],
  );
  const s = summarizeLodging(l.staying);
  assert.equal(s.people, 5);
  assert.equal(s.kids, 1);
  assert.equal(s.households, 2);
  assert.deepEqual(s.byPlace, { hlinne: 1, zlatnik: 0, other: 2, "": 2 });
  assert.deepEqual(s.byPayer, { us: 2, guest: 1, "": 2 });
  assert.equal(s.grid.other.us, 1);
  assert.equal(s.otherUnnamed, 1);
});

test("the store inserts, updates only the fields sent, and deletes in one batch", async () => {
  const inserted = await writeLodging([
    { kind: "insert", answerId: A1, inviteId: null, name: "Testová Anna", household: "", fields: { place: "hlinne" } },
    { kind: "insert", answerId: null, inviteId: null, name: "Hudobník Jeden", household: "Kapela", fields: { listed: true } },
  ]);
  assert.ok(inserted.ok);
  let list = await listLodging();
  assert.ok(list.ok);
  const anna = list.data.find((r) => r.name === "Testová Anna")!;
  const band = list.data.find((r) => r.name === "Hudobník Jeden")!;
  assert.deepEqual([anna.listed, anna.place, anna.payer], [true, "hlinne", ""]);

  assert.ok((await writeLodging([{ kind: "update", id: anna.id, fields: { payer: "us" } }, { kind: "delete", id: band.id }])).ok);
  list = await listLodging();
  assert.ok(list.ok);
  assert.deepEqual(
    list.data.map((r) => [r.name, r.place, r.payer]),
    [["Testová Anna", "hlinne", "us"]],
  );
});

test("one „áno“ on an invitation brings everyone counted on it, like the overview", () => {
  const invite = {
    id: INV,
    household: "Testovci",
    members: ["Testová Anna", "Testový Boris", "Skúšobný Cyril"],
    expected: 3,
    side: "both",
    group: "",
    contact: "",
    note: "",
    potential: false,
    potentialMembers: [],
    potentialSlots: 0,
  } as unknown as Invite;
  // Anna asks for a room for herself; Boris answers on his own, blank, later.
  const anna = answer(A1, ["Testová Anna"], "yes", "2026-11-01T10:00:00.000Z");
  const boris = answer(A2, ["Testový Boris"], "", "2026-11-05T10:00:00.000Z");
  const cyril = answer(A3, ["Skúšobný Cyril"], "no", "2026-11-03T10:00:00.000Z");
  const l = lodging([anna, boris, cyril], [], [invite]);
  assert.deepEqual(l.staying.map((s) => s.name).sort(), ["Skúšobný Cyril", "Testová Anna", "Testový Boris"]);
  // Without an invitation each answer stays its own household.
  const apart = lodging([anna, boris], []);
  assert.deepEqual([apart.staying.map((s) => s.name), apart.candidates.map((p) => p.name)], [["Testová Anna"], ["Testový Boris"]]);
});
