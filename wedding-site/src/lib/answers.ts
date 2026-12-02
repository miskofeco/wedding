// RSVP answers: the database is the record, the Google Sheet a copy kept in
// step by `mirrorAnswer`. A write that can't reach the Sheet stays marked
// `sheet_pending` and is retried by the next sync. Server-only.
import "server-only";
import { randomUUID } from "node:crypto";
import { db, dbConfigured, nowIso, type DatabaseRow } from "./db";
import { postgresConfigured, updatedAtSql, validPostgresVersion } from "./postgres";
import { withGuestDiet, type RsvpAnswer } from "./rsvp";
import type { Standing, StoredAnswer } from "./records";
import { sheetConfigured, sheetDelete, sheetUpsert } from "./sheet";

export type StoreResult<T = true> = { ok: true; data: T } | { ok: false; error: "not_configured" | "not_found" | "conflict" | "failed" };

/** Why an edit naming a version changed nothing: the row is gone, or someone changed it since. */
export async function missed(table: "answers" | "invites", id: string): Promise<{ ok: false; error: "conflict" | "not_found" }> {
  const { rows } = await (await db()).execute({ sql: `SELECT 1 FROM ${table} WHERE id = ? AND deleted_at IS NULL`, args: [id] });
  return { ok: false, error: rows.length ? "conflict" : "not_found" };
}

const str = (v: unknown) => (typeof v === "string" ? v : "");
const list = <T>(v: unknown, pick: (x: unknown) => T): T[] => {
  if (Array.isArray(v)) return v.map(pick);
  try {
    const parsed = JSON.parse(str(v));
    return Array.isArray(parsed) ? parsed.map(pick) : [];
  } catch {
    return [];
  }
};

export function toAnswer(r: DatabaseRow): StoredAnswer {
  const attending = Number(r.attending) === 1;
  // A row edited by hand (or a broken cell) can't make the counts disagree with the names:
  // someone coming has at least the respondent, and as many guests as names.
  // (Blank names keep their place, so kids and diets stay paired with the right person.)
  const named = list(r.party, String);
  const party = attending ? (named.length ? named : [str(r.name)]) : [];
  const kids = list(r.kids, (k) => k === true);
  const diets = list(r.diets, (d) => (typeof d === "string" ? d : ""));
  return {
    id: str(r.id),
    submittedAt: str(r.submitted_at),
    updatedAt: str(r.updated_at),
    source: r.source === "admin" ? "admin" : "web",
    inviteId: str(r.invite_id) || null,
    sheetPending: Number(r.sheet_pending) === 1,
    name: str(r.name),
    attending,
    guests: party.length,
    party,
    kids: party.map((_, i) => kids[i] === true),
    diets: party.map((_, i) => diets[i] ?? ""),
    stay: r.stay === "yes" || r.stay === "no" ? r.stay : "",
    dietary: str(r.dietary),
    message: str(r.message),
    excluded: list(r.uncounted, String),
    standing: r.standing === "keep" || r.standing === "replaced" ? r.standing : "",
    keptAt: str(r.kept_at) || null,
  };
}

async function guarded<T>(what: string, fn: () => Promise<StoreResult<T>>): Promise<StoreResult<T>> {
  if (!dbConfigured()) return { ok: false, error: "not_configured" };
  try {
    return await fn();
  } catch (err) {
    // The message can carry SQL, never answer data: statements use parameters.
    console.error(`Answers ${what} failed: ${err instanceof Error ? err.message : "unknown error"}`);
    return { ok: false, error: "failed" };
  }
}

export function listAnswers(): Promise<StoreResult<StoredAnswer[]>> {
  return guarded("list", async () => {
    const { rows } = await (await db()).execute("SELECT * FROM answers WHERE deleted_at IS NULL ORDER BY submitted_at DESC");
    return { ok: true, data: rows.map(toAnswer) };
  });
}

const fields = (a: RsvpAnswer) => [
  a.name,
  a.attending ? 1 : 0,
  a.attending ? a.guests : 0,
  JSON.stringify(a.attending ? a.party : []),
  JSON.stringify(a.attending ? a.kids : []),
  a.attending ? a.dietary : "",
  a.message,
  JSON.stringify(a.attending ? a.diets : []),
  a.attending ? a.stay : "",
];

/**
 * `submission` is the browser's key for this answer: an answer with a key the
 * database has already seen is stored only once, so a retry after a timeout
 * can't add a second row. A deleted answer gives its key up (`deleteAnswer`),
 * so a retry after the couple deleted it is stored again.
 */
export function createAnswer(answer: RsvpAnswer, source: "web" | "admin", submission = "", inviteId: string | null = null) {
  return guarded<string>("create", async () => {
    const client = await db();
    const id = randomUUID();
    const now = nowIso();
    const insert = `INSERT INTO answers (id, submitted_at, updated_at, source, submission, name, attending, guests, party, kids, dietary, message, diets, stay, invite_id)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;
    const args = [id, now, now, source, submission || null, ...fields(answer), inviteId];
    if (postgresConfigured()) {
      const { rows } = await client.execute({
        sql: `${insert} ON CONFLICT (submission) WHERE submission IS NOT NULL DO UPDATE SET
              updated_at = CASE WHEN (answers.name, answers.attending, answers.guests, answers.party, answers.kids, answers.dietary,
                                      answers.message, answers.diets, answers.stay) IS DISTINCT FROM
                                     (excluded.name, excluded.attending, excluded.guests, excluded.party, excluded.kids, excluded.dietary,
                                      excluded.message, excluded.diets, excluded.stay)
                           THEN GREATEST(excluded.updated_at, answers.updated_at + interval '1 millisecond') ELSE answers.updated_at END,
              name = excluded.name, attending = excluded.attending, guests = excluded.guests, party = excluded.party,
              kids = excluded.kids, dietary = excluded.dietary, message = excluded.message, diets = excluded.diets, stay = excluded.stay
              RETURNING id`,
        args,
      });
      return { ok: true, data: str(rows[0]?.id) };
    }
    // A retry may carry a changed answer (the guest edited it after a lost reply): the latest one counts.
    const seen = async () => {
      if (!submission) return null;
      const { rows } = await client.execute({ sql: "SELECT id FROM answers WHERE submission = ? AND deleted_at IS NULL", args: [submission] });
      if (!rows[0]) return null;
      const known = str(rows[0].id);
      await client.execute({
        sql: `UPDATE answers SET name = ?, attending = ?, guests = ?, party = ?, kids = ?, dietary = ?, message = ?, diets = ?, stay = ?,
              updated_at = ?, sheet_pending = 1
              WHERE id = ? AND NOT (name IS ? AND attending IS ? AND guests IS ? AND party IS ? AND kids IS ? AND dietary IS ?
              AND message IS ? AND diets IS ? AND stay IS ?)`,
        args: [...fields(answer), nowIso(), known, ...fields(answer)],
      });
      return known;
    };
    const known = await seen();
    if (known) return { ok: true, data: known };
    try {
      await client.execute({ sql: insert, args });
    } catch (err) {
      // An identical retry inserted it first (the key is unique): that one is this answer.
      const first = await seen();
      if (first) return { ok: true, data: first };
      throw err;
    }
    return { ok: true, data: id };
  });
}

/** Saves an edit made to the version `expected` (its `updatedAt`); "conflict" if it changed since. */
export function updateAnswer(id: string, answer: RsvpAnswer, inviteId: string | null, expected: string) {
  return guarded("update", async () => {
    if (!validPostgresVersion(expected)) return missed("answers", id);
    const res = await (await db()).execute({
      sql: `UPDATE answers SET name = ?, attending = ?, guests = ?, party = ?, kids = ?, dietary = ?, message = ?,
            diets = ?, stay = ?, invite_id = ?, updated_at = ${updatedAtSql()}, sheet_pending = ${postgresConfigured() ? 0 : 1}
            WHERE id = ? AND deleted_at IS NULL AND updated_at = ?`,
      args: [...fields(answer), inviteId, nowIso(), id, expected],
    });
    return res.rowsAffected ? { ok: true, data: true } : missed("answers", id);
  });
}

/**
 * Sets one guest's diet or allergy note (`index` in the answer's party) on the version `expected`.
 * Only `diets` and the household summary change; "conflict" if the answer changed since.
 */
export function setGuestDiet(id: string, index: number, diet: string, expected: string) {
  return guarded("diet", async () => {
    if (!validPostgresVersion(expected)) return missed("answers", id);
    const client = await db();
    const { rows } = await client.execute({ sql: "SELECT * FROM answers WHERE id = ? AND deleted_at IS NULL", args: [id] });
    if (!rows[0]) return { ok: false, error: "not_found" };
    const current = toAnswer(rows[0]);
    if (current.updatedAt !== expected) return { ok: false, error: "conflict" };
    if (!current.attending || !Number.isInteger(index) || index < 0 || index >= current.party.length) return { ok: false, error: "not_found" };
    const next = withGuestDiet(current, index, diet);
    const res = await client.execute({
      sql: `UPDATE answers SET diets = ?, dietary = ?, updated_at = ${updatedAtSql()}, sheet_pending = ${postgresConfigured() ? 0 : 1}
            WHERE id = ? AND deleted_at IS NULL AND updated_at = ?`,
      args: [JSON.stringify(next.diets), next.dietary, nowIso(), id, expected],
    });
    return res.rowsAffected ? { ok: true, data: true } : missed("answers", id);
  });
}

/** Assigns an answer to an invitation by hand, or (`null`) lets the names decide again. */
export function setAnswerInvite(id: string, inviteId: string | null) {
  return guarded("assign", async () => {
    const res = await (await db()).execute({
      sql: `UPDATE answers SET invite_id = ?, updated_at = ${updatedAtSql()}, sheet_pending = ${postgresConfigured() ? 0 : 1} WHERE id = ? AND deleted_at IS NULL`,
      args: [inviteId, nowIso(), id],
    });
    return res.rowsAffected ? { ok: true, data: true } : { ok: false, error: "not_found" };
  });
}

/**
 * The couple's choice of who in an answer isn't counted („Nepočítať“): `name` is
 * left out (`exclude`) or counted again. Read and written at one version, so two
 * taps at once can't undo each other.
 */
export function setPersonCounted(id: string, name: string, exclude: boolean) {
  return guarded("exclude", async () => {
    const client = await db();
    const { rows } = await client.execute({ sql: "SELECT * FROM answers WHERE id = ? AND deleted_at IS NULL", args: [id] });
    if (!rows[0]) return { ok: false, error: "not_found" };
    const a = toAnswer(rows[0]);
    if (!a.party.includes(name)) return { ok: false, error: "conflict" };
    const excluded = exclude ? [...new Set([...a.excluded, name])] : a.excluded.filter((n) => n !== name);
    const res = await client.execute({
      sql: `UPDATE answers SET uncounted = ?, updated_at = ${updatedAtSql()}, sheet_pending = ${postgresConfigured() ? 0 : 1}
            WHERE id = ? AND deleted_at IS NULL AND updated_at = ?`,
      args: [JSON.stringify(excluded), nowIso(), id, str(rows[0].updated_at)],
    });
    return res.rowsAffected ? { ok: true, data: true } : missed("answers", id);
  });
}

/**
 * Sets how answers stand against newer ones (records.ts `Standing`). „Vrátiť“ is
 * "keep" on one answer; „Ponechať túto“ is "keep" on it and "replaced" on the others.
 * "keep" records when (`kept_at`): only answers sent before then lose to it.
 */
export function setAnswerStanding(ids: string[], standing: Standing) {
  return guarded("standing", async () => {
    if (!ids.length) return { ok: true, data: true };
    const now = nowIso();
    const res = await (await db()).batch(
      ids.map((id) => ({
        sql: `UPDATE answers SET standing = ?, kept_at = ?, updated_at = ${updatedAtSql()}, sheet_pending = ${postgresConfigured() ? 0 : 1}
              WHERE id = ? AND deleted_at IS NULL`,
        args: [standing, standing === "keep" ? now : null, now, id],
      })),
      "write",
    );
    return res.every((r) => r.rowsAffected) ? { ok: true, data: true } : { ok: false, error: "not_found" };
  });
}

/**
 * Marks the answer deleted; the mirror removes it from the Sheet and then from
 * the database, or from the database at once when no Sheet is connected. Its
 * submission key is cleared, so the guest can send the answer again meanwhile.
 */
export function deleteAnswer(id: string) {
  return guarded("delete", async () => {
    const res = await (await db()).execute(postgresConfigured()
      ? { sql: "DELETE FROM answers WHERE id = ?", args: [id] }
      : { sql: "UPDATE answers SET deleted_at = ?, submission = NULL, sheet_pending = 1 WHERE id = ? AND deleted_at IS NULL", args: [nowIso(), id] });
    return res.rowsAffected ? { ok: true, data: true } : { ok: false, error: "not_found" };
  });
}

/** Copies one answer to the Sheet (or removes it there). True once the Sheet matches the database. */
export async function mirrorAnswer(id: string): Promise<boolean> {
  if (!dbConfigured() || !sheetConfigured()) return false;
  try {
    const client = await db();
    const { rows } = await client.execute({ sql: "SELECT * FROM answers WHERE id = ?", args: [id] });
    const r = rows[0];
    if (!r) return true;
    if (r.deleted_at) {
      const res = await sheetDelete("answers", id);
      if (!res.ok && res.error !== "not_found") return false;
      await client.execute({ sql: "DELETE FROM answers WHERE id = ? AND deleted_at IS NOT NULL", args: [id] });
      return true;
    }
    const a = toAnswer(r);
    const res = await sheetUpsert("answers", {
      id: a.id,
      submittedAt: a.submittedAt,
      updatedAt: a.updatedAt,
      source: a.source,
      submission: str(r.submission),
      invite: a.inviteId ?? "",
      name: a.name,
      attending: a.attending,
      guests: a.guests,
      party: a.party,
      kids: a.kids,
      dietary: a.dietary,
      message: a.message,
      stay: a.stay,
    });
    if (!res.ok) return false;
    // Only if nobody edited it meanwhile; otherwise that edit's own mirror (or the next sync) copies it.
    await client.execute({
      sql: "UPDATE answers SET sheet_pending = 0 WHERE id = ? AND updated_at = ? AND deleted_at IS NULL",
      args: [id, a.updatedAt],
    });
    return true;
  } catch (err) {
    console.error(`Answer mirror failed: ${err instanceof Error ? err.message : "unknown error"}`);
    return false;
  }
}

/** Removes every answer marked deleted. Only for when no Sheet is connected, so none waits for one. */
export async function purgeDeletedAnswers(): Promise<number> {
  if (!dbConfigured()) return 0;
  const res = await (await db()).execute("DELETE FROM answers WHERE deleted_at IS NOT NULL");
  return res.rowsAffected;
}

export async function pendingAnswerIds(): Promise<string[]> {
  if (!dbConfigured()) return [];
  const { rows } = await (await db()).execute("SELECT id FROM answers WHERE sheet_pending = 1");
  return rows.map((r) => str(r.id));
}
