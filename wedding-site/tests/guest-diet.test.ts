import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { withGuestDiet } from "../src/lib/rsvp.ts";

const dir = mkdtempSync(join(tmpdir(), "svadba-guest-diet-"));
process.env.LOCAL_DATABASE_URL = `file:${join(dir, "test.db")}`;
delete process.env.RSVP_SHEET_URL;
delete process.env.RSVP_SHEET_SECRET;
const { createAnswer, listAnswers, setGuestDiet } = await import("../src/lib/answers.ts");
const { resolveGuests } = await import("../src/lib/records.ts");
const { db } = await import("../src/lib/db.ts");

test.after(async () => {
  (await db()).close();
  rmSync(dir, { recursive: true, force: true });
});

const base = {
  name: "Testová Anna",
  attending: true,
  guests: 3,
  party: ["Testová Anna", "Testový Boris", "Testová Cilka"],
  kids: [false, false, true],
  diets: ["", "vegetariánska", ""],
  dietary: "Testový Boris: vegetariánska",
  stay: "" as const,
  message: "",
};

test("setting one guest's diet changes only that guest and rewrites the household summary", () => {
  const next = withGuestDiet(base, 2, "alergia na orechy");
  assert.deepEqual(next.diets, ["", "vegetariánska", "alergia na orechy"]);
  assert.equal(next.dietary, "Testový Boris: vegetariánska\nTestová Cilka: alergia na orechy");
  assert.deepEqual(next.party, base.party);
});

test("clearing a guest's diet removes it from the summary", () => {
  const next = withGuestDiet(base, 1, "   ");
  assert.deepEqual(next.diets, ["", "", ""]);
  assert.equal(next.dietary, "");
});

test("an older answer with only the household text keeps it for everyone else", () => {
  const old = { ...base, diets: ["", "", ""], dietary: "bez lepku" };
  const next = withGuestDiet(old, 0, "vegánska");
  assert.deepEqual(next.diets, ["vegánska", "bez lepku", "bez lepku"]);
});

test("a diet is cut to the RSVP limit", () => {
  assert.equal(withGuestDiet(base, 0, "x".repeat(500)).diets[0].length, 200);
});

test("the store saves one guest's diet, refuses a stale version and a missing guest", async () => {
  const created = await createAnswer(base, "admin");
  assert.ok(created.ok);
  const read = async () => {
    const all = await listAnswers();
    assert.ok(all.ok);
    return all.data.find((a) => a.id === created.data)!;
  };
  const before = await read();

  const saved = await setGuestDiet(created.data, 0, "bez laktózy", before.updatedAt);
  assert.ok(saved.ok);
  const after = await read();
  assert.deepEqual(after.diets, ["bez laktózy", "vegetariánska", ""]);
  assert.deepEqual(after.party, base.party, "names and children are untouched");
  assert.deepEqual(after.kids, base.kids);
  // The guest list shows the new note for that person.
  assert.equal(resolveGuests([after], []).people.find((p) => p.name === "Testová Anna")?.dietary, "bez laktózy");

  const stale = await setGuestDiet(created.data, 1, "vegánska", before.updatedAt);
  assert.deepEqual(stale, { ok: false, error: "conflict" });
  assert.deepEqual((await setGuestDiet(created.data, 7, "vegánska", after.updatedAt)).ok, false);
});
