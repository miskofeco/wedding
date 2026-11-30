import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "svadba-rsvp-action-"));
process.env.TURSO_DATABASE_URL = `file:${join(dir, "test.db")}`;
process.env.RSVP_SHEET_URL = "";
const { submitRsvp } = await import("../src/app/(site)/rsvp/actions.ts");
const { initialRsvpState } = await import("../src/lib/rsvp.ts");
const { db } = await import("../src/lib/db.ts");

test.after(async () => {
  (await db()).close();
  rmSync(dir, { recursive: true, force: true });
});

const answer = (code: string) => {
  const f = new FormData();
  f.set("code", code);
  f.set("name", "Testovací Hosť");
  f.set("attending", "no");
  return f;
};
const stored = async () => Number((await (await db()).execute("SELECT COUNT(*) AS n FROM answers")).rows[0]?.n ?? 0);

test("a complete answer with a wrong code is refused and nothing is stored", async () => {
  process.env.RSVP_CODE = "zlatnik-2027";
  const r = await submitRsvp(initialRsvpState, answer("zlatnik-2028"));
  assert.equal(r.status, "invalid");
  assert.ok(r.errors.code);
  assert.equal(r.values.name, "Testovací Hosť", "the guest keeps what they typed");
  assert.equal(await stored(), 0);
});

test("without RSVP_CODE the form refuses every answer", async () => {
  process.env.RSVP_CODE = "";
  const r = await submitRsvp(initialRsvpState, answer("zlatnik-2027"));
  assert.equal(r.status, "unavailable");
  assert.equal(await stored(), 0);
});

test("the right code, typed loosely, stores the answer", async () => {
  process.env.RSVP_CODE = "zlatnik-2027";
  const r = await submitRsvp(initialRsvpState, answer(" Zlatník 2027 "));
  assert.equal(r.status, "sent");
  assert.equal(await stored(), 1);
});
