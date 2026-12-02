import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "svadba-store-"));
process.env.LOCAL_DATABASE_URL = `file:${join(dir, "test.db")}`;
delete process.env.RSVP_SHEET_URL;
delete process.env.RSVP_SHEET_SECRET;
const { createAnswer, deleteAnswer, listAnswers, setAnswerInvite, setAnswerStanding, setPersonCounted, updateAnswer } = await import("../src/lib/answers.ts");
const { listSettled, setSettled } = await import("../src/lib/settled.ts");
const { createInvites, deleteInvite, listInvites, markReminded, setInvitePotential, updateInvite } = await import("../src/lib/invites.ts");
const { syncPending } = await import("../src/lib/mirror.ts");
const { db, migrate } = await import("../src/lib/db.ts");

test.after(async () => {
  (await db()).close();
  rmSync(dir, { recursive: true, force: true });
});

const count = async (table: "answers" | "invites") =>
  Number((await (await db()).execute(`SELECT COUNT(*) AS n FROM ${table}`)).rows[0].n);

const answer = {
  name: "Test Hosť",
  attending: true,
  guests: 1,
  party: ["Test Hosť"],
  kids: [false],
  diets: [""],
  dietary: "",
  stay: "" as const,
  message: "",
};

test("with no Sheet, a deleted answer leaves the database on the next sync", async () => {
  const created = await createAnswer(answer, "admin");
  assert.ok(created.ok);
  assert.ok((await deleteAnswer(created.data)).ok);
  assert.equal(await count("answers"), 1, "only marked until the sync");

  await syncPending();
  assert.equal(await count("answers"), 0);
});

test("with no Sheet, a deleted invitation leaves the database on the next sync", async () => {
  const created = await createInvites([
    { household: "Testovci", members: ["Test Hosť"], expected: 1, side: "both", group: "", contact: "", note: "", potential: false, potentialMembers: [], potentialSlots: 0 },
  ]);
  assert.ok(created.ok);
  assert.ok((await deleteInvite(created.data[0])).ok);

  await syncPending();
  assert.equal(await count("invites"), 0);
});

test("with no Sheet, rows that weren't deleted stay and keep waiting for one", async () => {
  const created = await createAnswer({ ...answer, name: "Druhý Test" }, "admin");
  assert.ok(created.ok);

  const result = await syncPending();
  assert.equal(result.left, 0);
  const { rows } = await (await db()).execute({ sql: "SELECT sheet_pending FROM answers WHERE id = ?", args: [created.data] });
  assert.equal(Number(rows[0].sheet_pending), 1);
});

const invite = { household: "Skúškovci", members: ["Prvý Skúška", "Druhá Skúška"], expected: 2, side: "both" as const, group: "", contact: "", note: "", potential: false, potentialMembers: [], potentialSlots: 0 };
const findAnswer = async (id: string) => {
  const listed = await listAnswers();
  assert.ok(listed.ok);
  return listed.data.find((a) => a.id === id);
};
const findInvite = async (id: string) => {
  const listed = await listInvites();
  assert.ok(listed.ok);
  return listed.data.find((i) => i.id === id);
};

test("an answer is created, updated, assigned and deleted", async () => {
  const created = await createAnswer({ ...answer, name: "Tretí Test", diets: ["bez lepku"], dietary: "bez lepku", stay: "yes" }, "web");
  assert.ok(created.ok);
  const id = created.data;
  assert.deepEqual(
    { ...(await findAnswer(id)), id: "", submittedAt: "", updatedAt: "" },
    { ...answer, name: "Tretí Test", diets: ["bez lepku"], dietary: "bez lepku", stay: "yes", id: "", submittedAt: "", updatedAt: "", source: "web", inviteId: null, sheetPending: true, excluded: [], standing: "", keptAt: null },
  );

  // Declining drops the party and the diet but keeps the message.
  const before = await findAnswer(id);
  assert.ok((await updateAnswer(id, { ...answer, name: "Tretí Test", attending: false, message: "Prepáčte" }, null, before!.updatedAt)).ok);
  const declined = await findAnswer(id);
  assert.deepEqual(
    [declined?.attending, declined?.guests, declined?.party, declined?.diets, declined?.dietary, declined?.stay, declined?.message],
    [false, 0, [], [], "", "", "Prepáčte"],
  );

  assert.ok((await setAnswerInvite(id, "some-invite")).ok);
  assert.equal((await findAnswer(id))?.inviteId, "some-invite");

  assert.ok((await deleteAnswer(id)).ok);
  assert.equal(await findAnswer(id), undefined);
  assert.deepEqual(await deleteAnswer(id), { ok: false, error: "not_found" });
  assert.deepEqual(await updateAnswer(id, answer, null, ""), { ok: false, error: "not_found" });
  assert.deepEqual(await setAnswerInvite(id, null), { ok: false, error: "not_found" });
});

test("an answer sent twice with the same submission key is stored once", async () => {
  const first = await createAnswer({ ...answer, name: "Štvrtý Test" }, "web", "submission-1");
  const again = await createAnswer({ ...answer, name: "Štvrtý Test" }, "web", "submission-1");
  assert.ok(first.ok && again.ok);
  assert.equal(again.data, first.data);
  const { rows } = await (await db()).execute({ sql: "SELECT COUNT(*) AS n FROM answers WHERE submission = ?", args: ["submission-1"] });
  assert.equal(Number(rows[0].n), 1);

  const other = await createAnswer({ ...answer, name: "Štvrtý Test" }, "web", "submission-2");
  assert.ok(other.ok && other.data !== first.data);
});

test("two identical retries at once store one answer and both succeed", async () => {
  const results = await Promise.all([1, 2, 3].map(() => createAnswer({ ...answer, name: "Súbežný Test" }, "web", "submission-race")));
  assert.ok(results.every((r) => r.ok));
  assert.equal(new Set(results.map((r) => r.ok && r.data)).size, 1);
  const { rows } = await (await db()).execute({ sql: "SELECT COUNT(*) AS n FROM answers WHERE submission = ?", args: ["submission-race"] });
  assert.equal(Number(rows[0].n), 1);
});

test("an answer the couple deleted doesn't swallow the guest's retry", async () => {
  const first = await createAnswer({ ...answer, name: "Zmazaný Test" }, "web", "submission-deleted");
  assert.ok(first.ok);
  assert.ok((await deleteAnswer(first.data)).ok);

  // Still in the database until the sync removes it, but no longer holding the key.
  const again = await createAnswer({ ...answer, name: "Zmazaný Test" }, "web", "submission-deleted");
  assert.ok(again.ok);
  assert.notEqual(again.data, first.data);
  assert.ok(await findAnswer(again.data), "the retry is stored");
  assert.equal(await findAnswer(first.data), undefined);
});

test("invitations are created, updated, reminded and deleted", async () => {
  const created = await createInvites([invite, { ...invite, household: "Pokusovci", expected: 1, side: "bride" }]);
  assert.ok(created.ok);
  assert.equal(created.data.length, 2);
  const [id, other] = created.data;
  assert.deepEqual(
    { ...(await findInvite(id)), id: "", createdAt: "", updatedAt: "" },
    { ...invite, id: "", createdAt: "", updatedAt: "", remindedAt: null, sheetPending: true },
  );
  assert.equal((await findInvite(other))?.side, "bride");

  assert.ok((await updateInvite(id, { ...invite, expected: 3, note: "s dieťaťom" }, (await findInvite(id))!.updatedAt)).ok);
  const updated = await findInvite(id);
  assert.deepEqual([updated?.expected, updated?.note], [3, "s dieťaťom"]);

  assert.ok((await markReminded(id, true)).ok);
  assert.ok((await findInvite(id))?.remindedAt);
  assert.ok((await markReminded(id, false)).ok);
  assert.equal((await findInvite(id))?.remindedAt, null);

  assert.ok((await deleteInvite(id)).ok);
  assert.equal(await findInvite(id), undefined);
  assert.ok(await findInvite(other), "the other invitation stays");
  assert.deepEqual(await deleteInvite(id), { ok: false, error: "not_found" });
  assert.deepEqual(await updateInvite(id, invite, ""), { ok: false, error: "not_found" });
});

test("deleting an invitation unlinks the answers assigned to it", async () => {
  const created = await createInvites([{ ...invite, household: "Odpájaní" }]);
  assert.ok(created.ok);
  const [inviteId] = created.data;
  const linked = await createAnswer({ ...answer, name: "Piaty Test" }, "admin", "", inviteId);
  assert.ok(linked.ok);
  await (await db()).execute({ sql: "UPDATE answers SET sheet_pending = 0 WHERE id = ?", args: [linked.data] });

  const before = await findAnswer(linked.data);
  await new Promise((r) => setTimeout(r, 2));
  assert.ok((await deleteInvite(inviteId)).ok);
  const after = await findAnswer(linked.data);
  assert.equal(after?.inviteId, null);
  assert.notEqual(after?.updatedAt, before?.updatedAt, "a mirror copying the old link can't mark it copied");
  assert.equal(after?.sheetPending, true, "the Sheet gets the change too");
});

test("migrations run once each, in order, and bump user_version", async () => {
  const { createClient } = await import("@libsql/client/sqlite3");
  const client = createClient({ url: `file:${join(dir, "migrate.db")}` });
  const version = async () => Number((await client.execute("PRAGMA user_version")).rows[0].user_version);
  try {
    await client.execute("CREATE TABLE t (a TEXT)");
    const migrations = ["ALTER TABLE t ADD COLUMN b TEXT", "ALTER TABLE t ADD COLUMN c TEXT"];
    await migrate(client, migrations);
    assert.equal(await version(), 2);

    // Already applied ones are skipped: running ALTER ... ADD COLUMN b again would throw.
    await migrate(client, [...migrations, "ALTER TABLE t ADD COLUMN d TEXT"]);
    assert.equal(await version(), 3);
    const { columns } = await client.execute("SELECT * FROM t");
    assert.deepEqual(columns, ["a", "b", "c", "d"]);

    await migrate(client, []);
    assert.equal(await version(), 3);
  } finally {
    client.close();
  }
});

test("a retry with the same key but a changed answer replaces the stored one", async () => {
  const first = await createAnswer({ ...answer, name: "Zmenený Test" }, "web", "submission-changed");
  assert.ok(first.ok);
  await (await db()).execute({ sql: "UPDATE answers SET sheet_pending = 0 WHERE id = ?", args: [first.data] });
  const same = await createAnswer({ ...answer, name: "Zmenený Test" }, "web", "submission-changed");
  assert.ok(same.ok && same.data === first.data);
  assert.equal((await findAnswer(first.data))?.sheetPending, false, "an identical retry changes nothing");

  const changed = await createAnswer({ ...answer, name: "Zmenený Test", attending: false, guests: 0, party: [], kids: [], diets: [] }, "web", "submission-changed");
  assert.ok(changed.ok && changed.data === first.data);
  const stored = await findAnswer(first.data);
  assert.deepEqual([stored?.attending, stored?.sheetPending], [false, true]);
});

test("an edit made to an older version is refused, not saved over the newer one", async () => {
  const created = await createAnswer({ ...answer, name: "Súperiaci Test" }, "admin");
  assert.ok(created.ok);
  const opened = (await findAnswer(created.data))!.updatedAt;
  await new Promise((r) => setTimeout(r, 2));
  assert.ok((await updateAnswer(created.data, { ...answer, name: "Prvá Úprava" }, null, opened)).ok);
  assert.deepEqual(await updateAnswer(created.data, { ...answer, name: "Druhá Úprava" }, null, opened), { ok: false, error: "conflict" });
  assert.equal((await findAnswer(created.data))?.name, "Prvá Úprava");

  const made = await createInvites([{ ...invite, household: "Súperiaci" }]);
  assert.ok(made.ok);
  const [inviteId] = made.data;
  const at = (await findInvite(inviteId))!.updatedAt;
  await new Promise((r) => setTimeout(r, 2));
  assert.ok((await updateInvite(inviteId, { ...invite, household: "Súperiaci", note: "prvá" }, at)).ok);
  assert.deepEqual(await updateInvite(inviteId, { ...invite, household: "Súperiaci", note: "druhá" }, at), { ok: false, error: "conflict" });
});

test("potential invitations and people are stored and moved between the tables", async () => {
  const made = await createInvites([{ ...invite, household: "Možnovci", expected: 3, potentialMembers: ["Druhá Skúška"], potentialSlots: 1 }]);
  assert.ok(made.ok);
  const [inviteId] = made.data;
  const find = async () => {
    const listed = await listInvites();
    assert.ok(listed.ok);
    return listed.data.find((i) => i.id === inviteId)!;
  };
  const saved = await find();
  assert.deepEqual([saved.potential, saved.potentialMembers, saved.potentialSlots], [false, ["Druhá Skúška"], 1]);
  await new Promise((r) => setTimeout(r, 2));
  assert.ok((await setInvitePotential(inviteId, true, saved.updatedAt)).ok);
  const moved = await find();
  assert.equal(moved.potential, true);
  assert.deepEqual(await setInvitePotential(inviteId, false, saved.updatedAt), { ok: false, error: "conflict" });
  assert.ok((await setInvitePotential(inviteId, false, moved.updatedAt)).ok);
  assert.equal((await find()).potential, false);
});

test("a bulk list sent twice at once adds each household once", async () => {
  const items = [{ ...invite, household: "Dvojití" }, { ...invite, household: "Dvojití Druhí" }];
  const results = await Promise.all([createInvites(items, true), createInvites(items, true)]);
  assert.ok(results.every((r) => r.ok));
  const listed = await listInvites();
  assert.ok(listed.ok);
  assert.equal(listed.data.filter((i) => i.household.startsWith("Dvojití")).length, 2);
  assert.equal(results.reduce((n, r) => n + (r.ok ? r.data.length : 0), 0), 2);
});

test("a migration another instance ran meanwhile doesn't stop the start-up", async () => {
  const { createClient } = await import("@libsql/client/sqlite3");
  const client = createClient({ url: `file:${join(dir, "migrate-race.db")}` });
  try {
    await client.execute("CREATE TABLE t (a TEXT)");
    const migrations = ["ALTER TABLE t ADD COLUMN b TEXT", "ALTER TABLE t ADD COLUMN c TEXT"];
    // The other instance finished the first one after this one read user_version 0.
    const racing = { ...client, execute: client.execute.bind(client), batch: async (s: Parameters<typeof client.batch>[0], m: Parameters<typeof client.batch>[1]) => {
      if (Number((await client.execute("PRAGMA user_version")).rows[0].user_version) === 0) await client.batch(["ALTER TABLE t ADD COLUMN b TEXT", "PRAGMA user_version = 1"], "write");
      return client.batch(s, m);
    } } as typeof client;
    await migrate(racing, migrations);
    assert.deepEqual((await client.execute("SELECT * FROM t")).columns, ["a", "b", "c"]);
  } finally {
    client.close();
  }
});

test("a content part saved meanwhile on another device isn't overwritten", async () => {
  const { readContent, saveContent } = await import("../src/lib/content.ts");
  const { faq } = (await readContent()).content;
  const q = (question: string) => [{ ...faq[0], question }];
  assert.equal(await saveContent("faq", q("Prvá verzia?"), null), "saved");
  assert.equal(await saveContent("faq", q("Tiež z výchozej?"), null), "conflict", "both opened the files' version");
  const { rows } = await (await db()).execute("SELECT updated_at FROM content WHERE key = 'faq'");
  const at = String(rows[0].updated_at);
  await new Promise((r) => setTimeout(r, 2));
  assert.equal(await saveContent("faq", q("Druhá verzia?"), at), "saved");
  assert.equal(await saveContent("faq", q("Zastaraná?"), at), "conflict");
});

test("a person the couple doesn't count is stored on the answer and survives an edit", async () => {
  const created = await createAnswer({ ...answer, name: "Hosť Plus", guests: 2, party: ["Hosť Plus", "Tom Navyše"], kids: [false, false], diets: ["", ""] }, "web");
  assert.ok(created.ok);
  const id = created.data;
  assert.ok((await setPersonCounted(id, "Tom Navyše", true)).ok);
  assert.deepEqual((await findAnswer(id))?.excluded, ["Tom Navyše"]);
  // An edit of the answer (or the guest's retry) doesn't count him again.
  const opened = (await findAnswer(id))!;
  assert.ok((await updateAnswer(id, { ...answer, name: "Hosť Plus", guests: 2, party: ["Hosť Plus", "Tom Navyše"], kids: [false, false], diets: ["", "vegán"], dietary: "Tom Navyše: vegán" }, null, opened.updatedAt)).ok);
  assert.deepEqual((await findAnswer(id))?.excluded, ["Tom Navyše"]);
  assert.ok((await setPersonCounted(id, "Tom Navyše", false)).ok);
  assert.deepEqual((await findAnswer(id))?.excluded, []);
  // Only names that are in the answer.
  assert.deepEqual(await setPersonCounted(id, "Niekto Iný", true), { ok: false, error: "conflict" });
  assert.deepEqual(await setPersonCounted("missing", "Tom Navyše", true), { ok: false, error: "not_found" });
});

test("restoring a replaced answer and keeping one of several are stored per answer", async () => {
  const one = await createAnswer({ ...answer, name: "Klára Skúšková" }, "web");
  const two = await createAnswer({ ...answer, name: "Klára Skúšková", attending: false, guests: 0, party: [], kids: [], diets: [] }, "web");
  assert.ok(one.ok && two.ok);
  const before = (await findAnswer(one.data))!.updatedAt;
  await new Promise((r) => setTimeout(r, 2));
  assert.ok((await setAnswerStanding([one.data], "keep")).ok);
  const kept = (await findAnswer(one.data))!;
  assert.equal(kept.standing, "keep");
  assert.ok(kept.keptAt && kept.keptAt > before, "restored now: answers sent later replace it again");
  // An edit moves the version, not the moment it was restored.
  await new Promise((r) => setTimeout(r, 2));
  assert.ok((await updateAnswer(one.data, { ...answer, name: "Klára Skúšková", message: "Poznámka" }, null, kept.updatedAt)).ok);
  assert.equal((await findAnswer(one.data))?.keptAt, kept.keptAt);
  assert.ok((await setAnswerStanding([two.data], "replaced")).ok);
  assert.deepEqual([(await findAnswer(two.data))?.standing, (await findAnswer(two.data))?.keptAt], ["replaced", null]);
  assert.deepEqual(await setAnswerStanding(["missing"], "keep"), { ok: false, error: "not_found" });
});

test("a settled review is stored with its stamp and can be put back", async () => {
  assert.deepEqual(await listSettled(), {});
  assert.ok((await setSettled("c-invite", "a1@2026-10-01")).ok);
  assert.ok((await setSettled("c-invite", "a1@2026-10-02")).ok, "settling again keeps one row");
  assert.deepEqual(await listSettled(), { "c-invite": "a1@2026-10-02" });
  assert.ok((await setSettled("c-invite", null)).ok);
  assert.deepEqual(await listSettled(), {});
});
