import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "svadba-admin-actions-"));
process.env.LOCAL_DATABASE_URL = `file:${join(dir, "test.db")}`;
process.env.RSVP_SHEET_URL = "";
process.env.ADMIN_PASSWORD = "a-test-password-long-enough";
process.env.ADMIN_SESSION_SECRET = "a-test-secret-of-at-least-32-characters";
const { countPerson, keepAnswer, saveAnswer, settleReview } = await import("../src/app/admin/actions.ts");
const { createAnswer, listAnswers } = await import("../src/lib/answers.ts");
const { createInvites, listInvites } = await import("../src/lib/invites.ts");
const { listSettled } = await import("../src/lib/settled.ts");
const { initialAdminState } = await import("../src/lib/admin.ts");
const { resolveGuests, reviewKey, settledWithoutInvite } = await import("../src/lib/records.ts");
const { startSession } = await import("../src/lib/auth.ts");
const { db } = await import("../src/lib/db.ts");
const { listActivity } = await import("../src/lib/activity.ts");

test.after(async () => {
  (await db()).close();
  rmSync(dir, { recursive: true, force: true });
});

const form = (fields: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  return f;
};
const guests = async () => {
  const [a, i] = await Promise.all([listAnswers(), listInvites()]);
  assert.ok(a.ok && i.ok);
  return { answers: a.data, g: resolveGuests(a.data, i.data, await listSettled()) };
};
const solo = (name: string, attending = true) => ({
  name,
  attending,
  guests: attending ? 1 : 0,
  party: attending ? [name] : [],
  kids: attending ? [false] : [],
  diets: attending ? [""] : [],
  dietary: "",
  stay: "" as const,
  message: "",
});

test("the couple keeps one of two answers, settles a review and refuses a +1", async () => {
  await startSession("baska");
  const made = await createInvites([
    { household: "Akční", members: ["Klára Akčná", "Ivan Akčný"], expected: 2, side: "both", group: "", contact: "", note: "", potential: false, potentialMembers: [], potentialSlots: 0 },
  ]);
  assert.ok(made.ok);
  const [inviteId] = made.data;
  const yes = await createAnswer({ ...solo("Klára Akčná"), guests: 2, party: ["Klára Akčná", "Ivan Akčný"], kids: [false, false], diets: ["", ""] }, "web");
  await new Promise((r) => setTimeout(r, 2));
  const no = await createAnswer(solo("Klára Akčná", false), "web");
  assert.ok(yes.ok && no.ok);
  let { g } = await guests();
  assert.deepEqual(g.superseded, { [yes.data]: no.data });

  // „Ponechať túto“ on the older yes: the no is set aside, the yes counts.
  assert.equal((await keepAnswer(initialAdminState, form({ id: yes.data, only: "1" }))).status, "saved");
  const kept = (await listActivity())?.[0];
  assert.deepEqual(kept && [kept.actor, kept.action, kept.target], ["baska", "answer.keep_only", yes.data]);
  ({ g } = await guests());
  assert.deepEqual([g.superseded, g.invites[inviteId].coming], [{ [no.data]: "" }, 2]);

  // „Označiť ako vyriešené“: stored at the stamp the server computes now.
  const plusOne = await createAnswer({ ...solo("Ivan Akčný"), guests: 2, party: ["Ivan Akčný", "Tom Navyše"], kids: [false, false], diets: ["", ""] }, "web");
  assert.ok(plusOne.ok);
  ({ g } = await guests());
  const dup = g.reviews.find((r) => r.kind === "duplicate");
  assert.ok(dup);
  assert.equal((await settleReview(initialAdminState, form({ key: reviewKey(dup) }))).status, "saved");
  ({ g } = await guests());
  assert.ok(!g.reviews.some((r) => r.kind === "duplicate") && g.settled.some((r) => r.kind === "duplicate"));
  assert.equal((await settleReview(initialAdminState, form({ key: "c-not-a-review" }))).status, "error");
  assert.equal((await settleReview(initialAdminState, form({ key: "x; DROP" }))).status, "error");

  // „Nepočítať“ the +1, then count him again.
  assert.ok(g.reviews.some((r) => r.kind === "extra"));
  assert.equal((await countPerson(initialAdminState, form({ id: plusOne.data, name: "Tom Navyše", count: "0" }))).status, "saved");
  ({ g } = await guests());
  assert.deepEqual([g.reviews.some((r) => r.kind === "extra"), g.dropped.map((p) => p.name)], [false, ["Tom Navyše"]]);
  // Excluding Tom changed the answer, so the settled duplicate is back to look at.
  assert.ok(g.reviews.some((r) => r.kind === "duplicate"));
  assert.equal((await countPerson(initialAdminState, form({ id: plusOne.data, name: "Tom Navyše", count: "1" }))).status, "saved");
  ({ g } = await guests());
  assert.ok(g.reviews.some((r) => r.kind === "extra"));
});

test("„Zapísať odpoveď“ keeps a child who answers for a household as a child", async () => {
  await startSession("baska");
  const made = await createInvites([
    { household: "Detskí", members: ["Oto Detský", "Ela Detská", "Bibi Detská"], expected: 3, side: "bride", group: "", contact: "", note: "", potential: false, potentialMembers: [], potentialSlots: 0 },
  ]);
  assert.ok(made.ok);
  const [inviteId] = made.data;
  // The parents say no, the two children come: what InviteAnswer sends.
  const f = form({ invite: inviteId, name: "Ela Detská", attending: "yes", guests: "2", "kid-1": "kid", party: "Bibi Detská", "kid-2": "kid", message: "" });
  assert.equal((await saveAnswer(initialAdminState, f)).status, "saved");
  const { g } = await guests();
  const mine = g.people.filter((p) => p.inviteId === inviteId);
  assert.deepEqual(mine.map((p) => [p.name, p.kid]), [["Ela Detská", true], ["Bibi Detská", true]]);
});

test("a „nie“ noted „len na vedomie“ can be put back on the list", async () => {
  await startSession("baska");
  const no = await createAnswer(solo("Cudzí Odmietajúci", false), "web");
  assert.ok(no.ok);
  let { g } = await guests();
  const r = g.reviews.find((x) => x.kind === "unlinked" && x.answerId === no.data);
  assert.ok(r);
  assert.equal((await settleReview(initialAdminState, form({ key: reviewKey(r) }))).status, "saved");
  ({ g } = await guests());
  assert.deepEqual(settledWithoutInvite(g).get(no.data)?.map((x) => x.kind), ["unlinked"]);
  assert.equal((await settleReview(initialAdminState, form({ key: reviewKey(r), undo: "1" }))).status, "saved");
  ({ g } = await guests());
  assert.ok(g.reviews.some((x) => x.kind === "unlinked" && x.answerId === no.data) && !settledWithoutInvite(g).has(no.data));
});
