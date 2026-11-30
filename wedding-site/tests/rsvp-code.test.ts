import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "svadba-rsvp-code-"));
process.env.TURSO_DATABASE_URL = `file:${join(dir, "test.db")}`;
const { CODE_TRIES, checkCode, codeMatches, configuredCode, normalizeCode } = await import("../src/lib/rsvp-code.ts");
const { db } = await import("../src/lib/db.ts");

test.after(async () => {
  (await db()).close();
  rmSync(dir, { recursive: true, force: true });
});

test("guests may type the code in any case, with spaces, dashes or diacritics", () => {
  assert.equal(normalizeCode("  zlatník-2027 "), "ZLATNIK2027");
  assert.equal(normalizeCode("Zlat Ník 2027"), "ZLATNIK2027");
  assert.equal(normalizeCode(null), "");
});

test("the code matches only the configured one", () => {
  const expected = configuredCode("ZLATNIK2027");
  assert.ok(expected);
  assert.ok(codeMatches("zlatnik 2027", expected));
  assert.ok(!codeMatches("ZLATNIK2028", expected));
  assert.ok(!codeMatches("", expected));
});

test("a missing or too short code counts as not configured", () => {
  assert.equal(configuredCode(undefined), null);
  assert.equal(configuredCode(""), null);
  assert.equal(configuredCode("ab-c 1"), null, "5 characters after normalising");
  assert.equal(configuredCode("abc-123"), "ABC123");
});

test("wrong codes are counted per address and then even the right code is refused", async () => {
  const ip = "203.0.113.20";
  for (let i = 0; i < CODE_TRIES; i++) assert.equal(await checkCode("NESPRAVNY", ip, "ZLATNIK2027"), "wrong");
  assert.equal(await checkCode("zlatnik 2027", ip, "ZLATNIK2027"), "blocked");
  assert.equal(await checkCode("zlatnik 2027", "203.0.113.21", "ZLATNIK2027"), "ok", "another address has its own count");
});

test("the right code resets the count", async () => {
  const ip = "203.0.113.30";
  for (let i = 0; i < CODE_TRIES - 1; i++) await checkCode("NESPRAVNY", ip, "ZLATNIK2027");
  assert.equal(await checkCode("ZLATNIK2027", ip, "ZLATNIK2027"), "ok");
  for (let i = 0; i < CODE_TRIES; i++) assert.equal(await checkCode("NESPRAVNY", ip, "ZLATNIK2027"), "wrong");
});

test("without a code set up nothing is accepted", async () => {
  assert.equal(await checkCode("anything", "203.0.113.40", null), "unavailable");
});
