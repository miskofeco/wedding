import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "svadba-rsvp-action-"));
process.env.LOCAL_DATABASE_URL = `file:${join(dir, "test.db")}`;
process.env.RSVP_SHEET_URL = "";
process.env.ADMIN_SESSION_SECRET = "a-test-secret-of-at-least-32-characters";
const { submitRsvp, unlockRsvp } = await import("../src/app/(site)/rsvp/actions.ts");
const { initialRsvpState } = await import("../src/lib/rsvp.ts");
const { db } = await import("../src/lib/db.ts");
const { listActivity } = await import("../src/lib/activity.ts");
const { jar } = await import("./fakes/next-headers.ts");

test.after(async () => {
  (await db()).close();
  rmSync(dir, { recursive: true, force: true });
});

const answer = () => {
  const f = new FormData();
  f.set("name", "Testovací Hosť");
  f.set("attending", "no");
  return f;
};
const typed = (code: string) => {
  const f = new FormData();
  f.set("code", code);
  return f;
};
const stored = async () => Number((await (await db()).execute("SELECT COUNT(*) AS n FROM answers")).rows[0]?.n ?? 0);

test("a wrong code keeps the gate shut and sets no cookie", async () => {
  jar.clear();
  process.env.RSVP_CODE = "zlatnik-2027";
  const r = await unlockRsvp({}, typed("zlatnik-2028"));
  assert.ok(r.error);
  assert.equal(r.code, "zlatnik-2028", "the guest can correct what they typed");
  assert.equal(jar.size, 0);
});

test("without RSVP_CODE the gate opens for no one", async () => {
  jar.clear();
  process.env.RSVP_CODE = "";
  const r = await unlockRsvp({}, typed("zlatnik-2027"));
  assert.ok(r.error);
  assert.equal(jar.size, 0);
});

test("an answer posted without passing the gate is refused and nothing is stored", async () => {
  jar.clear();
  process.env.RSVP_CODE = "zlatnik-2027";
  const r = await submitRsvp(initialRsvpState, answer());
  assert.equal(r.status, "locked");
  assert.equal(r.values.name, "Testovací Hosť", "the guest keeps what they typed");
  assert.equal(await stored(), 0);
});

test("a forged cookie does not open the form", async () => {
  jar.clear();
  process.env.RSVP_CODE = "zlatnik-2027";
  jar.set("bm_rsvp", "rsvp.forged");
  assert.equal((await submitRsvp(initialRsvpState, answer())).status, "locked");
  assert.equal(await stored(), 0);
});

test("the right code, typed loosely, opens the form and the answer is stored", async () => {
  jar.clear();
  process.env.RSVP_CODE = "zlatnik-2027";
  await assert.rejects(unlockRsvp({}, typed(" Zlatník 2027 ")), { redirectTo: "/rsvp" });
  assert.ok(jar.get("bm_rsvp"));
  const r = await submitRsvp(initialRsvpState, answer());
  assert.equal(r.status, "sent");
  assert.equal(await stored(), 1);
  // Logged anonymously: no answer id, nothing that names the guest.
  const sent = (await listActivity())?.find((e) => e.action === "rsvp.submit");
  assert.deepEqual(sent && [sent.actor, sent.target], ["guest", ""]);
  assert.ok((await listActivity())?.some((e) => e.action === "rsvp.unlock"));
});

test("changing RSVP_CODE locks out browsers that passed the old code", async () => {
  process.env.RSVP_CODE = "novy-kod-2027";
  assert.equal((await submitRsvp(initialRsvpState, answer())).status, "locked");
  assert.equal(await stored(), 1);
});
