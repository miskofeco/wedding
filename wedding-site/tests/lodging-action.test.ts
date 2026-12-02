import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { jar } from "./fakes/next-headers.ts";

const dir = mkdtempSync(join(tmpdir(), "svadba-lodging-action-"));
process.env.LOCAL_DATABASE_URL = `file:${join(dir, "test.db")}`;
delete process.env.RSVP_SHEET_URL;
delete process.env.RSVP_SHEET_SECRET;
delete process.env.SUPABASE_DATABASE_URL;
process.env.ADMIN_PASSWORD = "lodging-test-password";
process.env.ADMIN_SESSION_SECRET = "lodging-test-secret-lodging-test-secret";
const { saveLodging, addLodgingGuest } = await import("../src/app/admin/actions.ts");
const { createAnswer, deleteAnswer, listAnswers } = await import("../src/lib/answers.ts");
const { listInvites } = await import("../src/lib/invites.ts");
const { listLodging } = await import("../src/lib/lodging-store.ts");
const { resolveGuests } = await import("../src/lib/records.ts");
const { resolveLodging } = await import("../src/lib/lodging.ts");
const { createToken } = await import("../src/lib/session.ts");
const { db } = await import("../src/lib/db.ts");
const { initialAdminState } = await import("../src/lib/admin.ts");

test.after(async () => {
  (await db()).close();
  rmSync(dir, { recursive: true, force: true });
});

const now = Math.floor(Date.now() / 1000);
jar.set("bm_admin", createToken(process.env.ADMIN_SESSION_SECRET!, process.env.ADMIN_PASSWORD!, now, now + 600, "baska"));

const form = (fields: Record<string, string | string[]>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) for (const x of [v].flat()) f.append(k, x);
  return f;
};
const base = { attending: true, kids: [false, false], diets: ["", ""], dietary: "", message: "" };
const staying = async () => {
  const [a, i, l] = await Promise.all([listAnswers(), listInvites(), listLodging()]);
  assert.ok(a.ok && i.ok && l.ok);
  return resolveLodging(resolveGuests(a.data, i.data).people, a.data, l.data, i.data);
};

test("a person from the guest list gets one row: the first change inserts it, the next updates it", async () => {
  const created = await createAnswer({ ...base, name: "Testová Anna", guests: 2, party: ["Testová Anna", "Testový Boris"], stay: "yes" }, "web");
  assert.ok(created.ok);
  const key = `p:${created.data}:1`;
  assert.equal((await saveLodging(initialAdminState, form({ op: "set", t: key, place: "zlatnik" }))).status, "saved");
  assert.equal((await saveLodging(initialAdminState, form({ op: "set", t: key, payer: "us" }))).status, "saved");
  const rows = await listLodging();
  assert.ok(rows.ok);
  assert.deepEqual(rows.data.map((r) => [r.name, r.place, r.payer]), [["Testový Boris", "zlatnik", "us"]]);

  // The same person again by their key updates that row, it never adds a second one.
  await saveLodging(initialAdminState, form({ op: "set", t: key, place: "hlinne" }));
  const again = await listLodging();
  assert.ok(again.ok);
  assert.equal(again.data.length, 1);
  assert.equal(again.data[0].place, "hlinne");
});

test("a household changes in one call, and bad values are refused", async () => {
  const l = await staying();
  const keys = l.staying.map((s) => s.key);
  assert.equal((await saveLodging(initialAdminState, form({ op: "set", t: keys, payer: "guest" }))).status, "saved");
  assert.deepEqual((await staying()).staying.map((s) => s.payer), ["guest", "guest"]);
  assert.equal((await saveLodging(initialAdminState, form({ op: "set", t: keys, place: "hotel" }))).status, "error");
  assert.equal((await saveLodging(initialAdminState, form({ op: "drop", t: keys }))).status, "error");
});

test("removing someone typed in by name deletes them", async () => {
  assert.equal((await addLodgingGuest(initialAdminState, form({ name: "Hudobník Skúšobný", household: "Kapela", place: "other", placeNote: "U rodiny", payer: "" }))).status, "saved");
  const band = (await staying()).staying.find((s) => s.source === "manual");
  assert.equal(band?.placeNote, "U rodiny");
  assert.equal((await saveLodging(initialAdminState, form({ op: "remove", t: band!.key }))).status, "saved");
  const rows = await listLodging();
  assert.ok(rows.ok);
  assert.ok(!rows.data.some((r) => r.name === "Hudobník Skúšobný"));
});

test("dismissing a decision about someone no longer coming doesn't hide them if they answer again", async () => {
  const created = await createAnswer({ ...base, name: "Skúšobná Dana", guests: 1, party: ["Skúšobná Dana"], kids: [false], diets: [""], stay: "yes" }, "web", "dana-1");
  assert.ok(created.ok);
  await saveLodging(initialAdminState, form({ op: "set", t: `p:${created.data}:0`, place: "hlinne" }));
  await deleteAnswer(created.data);
  const stale = (await staying()).stale;
  assert.deepEqual(stale.map((r) => r.name), ["Skúšobná Dana"]);
  assert.equal((await saveLodging(initialAdminState, form({ op: "remove", t: stale[0].id }))).status, "saved");
  assert.equal((await staying()).stale.length, 0);

  // She answers again and asks for a room: she is back on the list.
  await createAnswer({ ...base, name: "Skúšobná Dana", guests: 1, party: ["Skúšobná Dana"], kids: [false], diets: [""], stay: "yes" }, "web", "dana-2");
  assert.ok((await staying()).staying.some((s) => s.name === "Skúšobná Dana"));
});

test("without a signed-in admin nothing is saved", async () => {
  jar.clear();
  await assert.rejects(() => saveLodging(initialAdminState, form({ op: "set", t: "p:00000000-0000-4000-8000-000000000001:0", place: "hlinne" })));
});
