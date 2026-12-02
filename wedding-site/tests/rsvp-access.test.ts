import { test } from "node:test";
import assert from "node:assert/strict";

const { accessTokenValid, createAccessToken } = await import("../src/lib/rsvp-access.ts");
const { createToken, verifyToken } = await import("../src/lib/session.ts");

const secret = "a-test-secret-of-at-least-32-characters";

test("an access token opens only for the same code and secret", () => {
  const token = createAccessToken(secret, "ZLATNIK2027");
  assert.ok(accessTokenValid(token, secret, "ZLATNIK2027"));
  assert.ok(!accessTokenValid(token, secret, "ZLATNIK2028"));
  assert.ok(!accessTokenValid(token, `${secret}-rotated`, "ZLATNIK2027"));
  assert.ok(!accessTokenValid(`${token}x`, secret, "ZLATNIK2027"));
});

test("an RSVP access token is never an admin session, nor the reverse", () => {
  const now = 1_800_000_000;
  const password = "an-admin-password";
  assert.ok(!verifyToken(createAccessToken(secret, password), secret, password, now));
  assert.ok(!accessTokenValid(createToken(secret, password, now, now + 60, "baska"), secret, password));
});
