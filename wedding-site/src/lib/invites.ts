// The guest list: one row per invitation (household). Same pattern as
// answers.ts: the database is the record, the Sheet tab „Pozvaní“ a copy.
// Server-only.
import "server-only";
import { randomUUID } from "node:crypto";
import { db, dbConfigured, nowIso, type DatabaseRow } from "./db";
import { postgresConfigured, updatedAtSql, validPostgresVersion } from "./postgres";
import { isSide, type Invite, type InviteInput } from "./records";
import { sheetConfigured, sheetDelete, sheetUpsert } from "./sheet";
import { missed, type StoreResult } from "./answers";

const str = (v: unknown) => (typeof v === "string" ? v : "");

/** A JSON list of names (text in SQLite, jsonb in Postgres); a broken cell reads as none. */
function names(v: unknown): string[] {
  try {
    const parsed = Array.isArray(v) ? v : JSON.parse(str(v) || "[]");
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

function toInvite(r: DatabaseRow): Invite {
  const members = names(r.members);
  const expected = Number(r.expected) || 1;
  return {
    id: str(r.id),
    createdAt: str(r.created_at),
    updatedAt: str(r.updated_at),
    household: str(r.household),
    members,
    expected,
    side: isSide(r.side) ? r.side : "both",
    group: str(r.grp),
    contact: str(r.contact),
    note: str(r.note),
    remindedAt: str(r.reminded_at) || null,
    sheetPending: Number(r.sheet_pending) === 1,
    potential: Number(r.potential) === 1,
    potentialMembers: names(r.potential_members).filter((m) => members.includes(m)),
    potentialSlots: Math.min(Math.max(0, Math.floor(Number(r.potential_slots) || 0)), Math.max(0, expected - members.length)),
  };
}

async function guarded<T>(what: string, fn: () => Promise<StoreResult<T>>): Promise<StoreResult<T>> {
  if (!dbConfigured()) return { ok: false, error: "not_configured" };
  try {
    return await fn();
  } catch (err) {
    console.error(`Invites ${what} failed: ${err instanceof Error ? err.message : "unknown error"}`);
    return { ok: false, error: "failed" };
  }
}

export function listInvites() {
  return guarded<Invite[]>("list", async () => {
    const order = postgresConfigured() ? "lower(household), id" : "household COLLATE NOCASE";
    const { rows } = await (await db()).execute(`SELECT * FROM invites WHERE deleted_at IS NULL ORDER BY ${order}`);
    return { ok: true, data: rows.map(toInvite) };
  });
}

const args = (i: InviteInput) => [
  i.household, JSON.stringify(i.members), i.expected, i.side, i.group, i.contact, i.note,
  i.potential ? 1 : 0, JSON.stringify(i.potentialMembers), i.potentialSlots,
];

/**
 * Adds invitations; the ids of those added. `skipExisting` leaves out a household already listed under the
 * same name, checked in the same transaction, so a bulk list sent twice at once is added once.
 */
export function createInvites(items: InviteInput[], skipExisting = false) {
  return guarded<string[]>("create", async () => {
    if (!items.length) return { ok: true, data: [] };
    const now = nowIso();
    const ids = items.map(() => randomUUID());
    const postgres = postgresConfigured();
    // Serialize bulk duplicate checks with other invitation writes.
    const lock = postgres && skipExisting ? ["LOCK TABLE invites IN SHARE ROW EXCLUSIVE MODE"] : [];
    const res = await (await db()).batch(
      [...lock, ...items.map((i, n) => ({
        sql: `INSERT INTO invites (id, created_at, updated_at, household, members, expected, side, grp, contact, note,
                potential, potential_members, potential_slots)
              SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
              WHERE ? = 0 OR NOT EXISTS (SELECT 1 FROM invites WHERE household = ? AND deleted_at IS NULL)`,
        args: [ids[n], now, now, ...args(i), skipExisting ? 1 : 0, i.household],
      }))],
      "write",
    );
    return { ok: true, data: ids.filter((_, n) => res[n + lock.length].rowsAffected > 0) };
  });
}

/** Saves an edit made to the version `expected` (its `updatedAt`); "conflict" if it changed since. */
export function updateInvite(id: string, i: InviteInput, expected: string) {
  return guarded("update", async () => {
    if (!validPostgresVersion(expected)) return missed("invites", id);
    const res = await (await db()).execute({
      sql: `UPDATE invites SET household = ?, members = ?, expected = ?, side = ?, grp = ?, contact = ?, note = ?,
            potential = ?, potential_members = ?, potential_slots = ?, updated_at = ${updatedAtSql()}, sheet_pending = ${postgresConfigured() ? 0 : 1}
            WHERE id = ? AND deleted_at IS NULL AND updated_at = ?`,
      args: [...args(i), nowIso(), id, expected],
    });
    return res.rowsAffected ? { ok: true, data: true } : missed("invites", id);
  });
}

/** Moves an invitation between the potential and the active ones, if unchanged since `expected` (its `updatedAt`). */
export function setInvitePotential(id: string, potential: boolean, expected: string) {
  return guarded("potential", async () => {
    if (!validPostgresVersion(expected)) return missed("invites", id);
    const res = await (await db()).execute({
      sql: `UPDATE invites SET potential = ?, updated_at = ${updatedAtSql()}, sheet_pending = ${postgresConfigured() ? 0 : 1}
            WHERE id = ? AND deleted_at IS NULL AND updated_at = ?`,
      args: [potential ? 1 : 0, nowIso(), id, expected],
    });
    return res.rowsAffected ? { ok: true, data: true } : missed("invites", id);
  });
}

/** Records that a reminder went out today (or clears it with `false`). */
export function markReminded(id: string, reminded: boolean) {
  return guarded("remind", async () => {
    const now = nowIso();
    const res = await (await db()).execute({
      sql: `UPDATE invites SET reminded_at = ?, updated_at = ${updatedAtSql()}, sheet_pending = ${postgresConfigured() ? 0 : 1}
            WHERE id = ? AND deleted_at IS NULL`,
      args: [reminded ? now : null, now, id],
    });
    return res.rowsAffected ? { ok: true, data: true } : { ok: false, error: "not_found" };
  });
}

/** Marks the invitation deleted; removed from the database like an answer (see `deleteAnswer`). */
export function deleteInvite(id: string) {
  return guarded("delete", async () => {
    const client = await db();
    if (postgresConfigured()) {
      const [, , deleted] = await client.batch([
        { sql: "SELECT id FROM invites WHERE id = ? FOR UPDATE", args: [id] },
        { sql: `UPDATE answers SET invite_id = NULL, updated_at = ${updatedAtSql()} WHERE invite_id = ?`, args: [nowIso(), id] },
        { sql: "DELETE FROM invites WHERE id = ?", args: [id] },
      ], "write");
      return deleted.rowsAffected ? { ok: true, data: true } : { ok: false, error: "not_found" };
    }
    const res = await client.batch(
      [
        { sql: "UPDATE invites SET deleted_at = ?, sheet_pending = 1 WHERE id = ? AND deleted_at IS NULL", args: [nowIso(), id] },
        // Answers assigned to it by hand go back to matching by name.
        // updated_at too: a mirror copying one of them right now must not mark the old link as copied.
        { sql: "UPDATE answers SET invite_id = NULL, updated_at = ?, sheet_pending = 1 WHERE invite_id = ?", args: [nowIso(), id] },
      ],
      "write",
    );
    return res[0].rowsAffected ? { ok: true, data: true } : { ok: false, error: "not_found" };
  });
}

export async function mirrorInvite(id: string): Promise<boolean> {
  if (!dbConfigured() || !sheetConfigured()) return false;
  try {
    const client = await db();
    const { rows } = await client.execute({ sql: "SELECT * FROM invites WHERE id = ?", args: [id] });
    const r = rows[0];
    if (!r) return true;
    if (r.deleted_at) {
      const res = await sheetDelete("invites", id);
      if (!res.ok && res.error !== "not_found") return false;
      await client.execute({ sql: "DELETE FROM invites WHERE id = ? AND deleted_at IS NOT NULL", args: [id] });
      return true;
    }
    const i = toInvite(r);
    const res = await sheetUpsert("invites", {
      id: i.id,
      createdAt: i.createdAt,
      updatedAt: i.updatedAt,
      household: i.household,
      members: i.members,
      expected: i.expected,
      side: i.side,
      group: i.group,
      contact: i.contact,
      note: i.note,
      remindedAt: i.remindedAt ?? "",
    });
    if (!res.ok) return false;
    await client.execute({
      sql: "UPDATE invites SET sheet_pending = 0 WHERE id = ? AND updated_at = ? AND deleted_at IS NULL",
      args: [id, i.updatedAt],
    });
    return true;
  } catch (err) {
    console.error(`Invite mirror failed: ${err instanceof Error ? err.message : "unknown error"}`);
    return false;
  }
}

/** Removes every invitation marked deleted. Only for when no Sheet is connected. */
export async function purgeDeletedInvites(): Promise<number> {
  if (!dbConfigured()) return 0;
  const res = await (await db()).execute("DELETE FROM invites WHERE deleted_at IS NOT NULL");
  return res.rowsAffected;
}

export async function pendingInviteIds(): Promise<string[]> {
  if (!dbConfigured()) return [];
  const { rows } = await (await db()).execute("SELECT id FROM invites WHERE sheet_pending = 1");
  return rows.map((r) => str(r.id));
}
