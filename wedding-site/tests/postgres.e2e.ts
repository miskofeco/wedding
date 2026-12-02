import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { Client } from "pg";
import { createAnswer, deleteAnswer, listAnswers, updateAnswer } from "../src/lib/answers";
import { createAttemptLimiter } from "../src/lib/attempts";
import { db } from "../src/lib/db";
import { createInvites, deleteInvite, listInvites, updateInvite } from "../src/lib/invites";

const url = new URL(process.env.LOCAL_TEST_POSTGRES_URL ?? "");
assert.ok(["localhost", "127.0.0.1", "[::1]"].includes(url.hostname), "Use a disposable local Postgres database");
process.env.SUPABASE_DATABASE_URL = url.toString();
process.env.SITE_VARIANT = "test";

test("Postgres preserves RSVP retries, edit versions, invite matching and role isolation", async (t) => {
  const suffix = randomUUID();
  const household = { household: `Test household ${suffix}`, members: ["Kontrolná Osoba"], expected: 1, side: "both" as const, group: "", contact: "", note: "", potential: false, potentialMembers: [] as string[], potentialSlots: 0 };
  const inviteInput = { ...household, members: [...household.members] };
  const reply = { name: "Kontrolná Osoba", attending: true, guests: 1, party: ["Kontrolná Osoba"], kids: [false], diets: ["bez mlieka"], stay: "yes", dietary: "", message: "" } as const;
  const answer = { ...reply, party: [...reply.party], kids: [...reply.kids], diets: [...reply.diets] };
  const limiter = createAttemptLimiter(2, 60_000);

  t.after(async () => {
    const client = await db();
    try {
      await limiter.clear(suffix);
      await client.batch([
        { sql: "DELETE FROM answers WHERE submission = ?", args: [suffix] },
        { sql: "DELETE FROM invites WHERE household = ?", args: [inviteInput.household] },
      ], "write");
    } finally {
      await client.close();
    }
  });

  const invited = await Promise.all([createInvites([inviteInput], true), createInvites([inviteInput], true)]);
  const ids = invited.flatMap((result) => {
    assert.ok(result.ok);
    return result.data;
  });
  assert.equal(ids.length, 1);
  const invites = await listInvites();
  assert.ok(invites.ok);
  const invite = invites.data.find((item) => item.id === ids[0]);
  assert.ok(invite);
  assert.deepEqual(invite.members, inviteInput.members);
  assert.ok((await updateInvite(invite.id, { ...inviteInput, note: "edited" }, invite.updatedAt)).ok);
  assert.deepEqual(await updateInvite(invite.id, inviteInput, invite.updatedAt), { ok: false, error: "conflict" });

  const [first, retry] = await Promise.all([createAnswer(answer, "web", suffix, invite.id), createAnswer(answer, "web", suffix, invite.id)]);
  assert.ok(first.ok);
  assert.deepEqual(first, retry);
  const answers = await listAnswers();
  assert.ok(answers.ok);
  const stored = answers.data.find((item) => item.id === first.data);
  assert.ok(stored);
  assert.deepEqual(stored.diets, answer.diets);
  assert.equal(stored.submittedAt, stored.updatedAt);
  assert.ok((await createAnswer({ ...answer, message: "edited" }, "web", suffix, invite.id)).ok);
  assert.deepEqual(await updateAnswer(first.data, answer, invite.id, stored.updatedAt), { ok: false, error: "conflict" });
  assert.ok((await deleteInvite(invite.id)).ok);
  const afterDelete = await listAnswers();
  assert.ok(afterDelete.ok);
  assert.equal(afterDelete.data.find((item) => item.id === first.data)?.inviteId, null);
  assert.ok((await deleteAnswer(first.data)).ok);
  const resubmitted = await createAnswer(answer, "web", suffix);
  assert.ok(resubmitted.ok);
  assert.notEqual(resubmitted.data, first.data);

  assert.deepEqual(await Promise.all([limiter.attempt(suffix), limiter.attempt(suffix), limiter.attempt(suffix)]), [true, true, false]);

  const role = new Client({ connectionString: url.toString() });
  await role.connect();
  try {
    await assert.rejects(role.query("SELECT * FROM wedding_public.answers"), { code: "42501" });
  } finally {
    await role.end();
  }
});
