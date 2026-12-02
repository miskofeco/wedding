import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "svadba-activity-"));
process.env.LOCAL_DATABASE_URL = `file:${join(dir, "test.db")}`;
const { listActivity, logActivity } = await import("../src/lib/activity.ts");
const { db } = await import("../src/lib/db.ts");

test.after(async () => {
  (await db()).close();
  rmSync(dir, { recursive: true, force: true });
});

test("entries come back newest first, and unknown actions are left out", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse("2027-05-01T10:00:00Z") });
  await logActivity("guest", "rsvp.submit", "a-1", "áno · 2");
  t.mock.timers.tick(1000);
  await logActivity("misko", "invite.delete", "i-1");
  await (await db()).execute("INSERT INTO activity (id, at, actor, action) VALUES ('x', '2027-05-01T11:00:00.000Z', 'baska', 'gone.action')");
  const log = await listActivity();
  assert.deepEqual(
    log?.map((e) => [e.actor, e.action, e.target, e.detail]),
    [["misko", "invite.delete", "i-1", ""], ["guest", "rsvp.submit", "a-1", "áno · 2"]],
  );
});
