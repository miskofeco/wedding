// Reviews the couple marked as settled („Označiť ako vyriešené“, „len na vedomie“).
// Each row keeps the review's key and the stamp of the answers it was settled at
// (records.ts `Guests.stamps`): once those answers change, the stamp no longer
// matches and the review is back. Not copied to the Sheet. Server-only.
import "server-only";
import { db, dbConfigured, nowIso } from "./db";
import type { StoreResult } from "./answers";

export const SETTLED_LIMITS = { key: 400, stamp: 2000 } as const;

/** Review key → stamp. A database that can't answer settles nothing, so every review shows. */
export async function listSettled(): Promise<Record<string, string>> {
  if (!dbConfigured()) return {};
  try {
    const { rows } = await (await db()).execute("SELECT key, stamp FROM settled");
    return Object.fromEntries(rows.map((r) => [String(r.key), String(r.stamp)]));
  } catch (err) {
    console.error(`Settled reviews unavailable: ${err instanceof Error ? err.message : "unknown error"}`);
    return {};
  }
}

/** Settles a review at `stamp`, or (`stamp` null) puts it back on the list. */
export async function setSettled(key: string, stamp: string | null): Promise<StoreResult> {
  if (!dbConfigured()) return { ok: false, error: "not_configured" };
  try {
    const client = await db();
    if (stamp === null) await client.execute({ sql: "DELETE FROM settled WHERE key = ?", args: [key] });
    else
      await client.execute({
        sql: `INSERT INTO settled (key, stamp, settled_at) VALUES (?, ?, ?)
              ON CONFLICT (key) DO UPDATE SET stamp = excluded.stamp, settled_at = excluded.settled_at`,
        args: [key, stamp, nowIso()],
      });
    return { ok: true, data: true };
  } catch (err) {
    console.error(`Settling a review failed: ${err instanceof Error ? err.message : "unknown error"}`);
    return { ok: false, error: "failed" };
  }
}
