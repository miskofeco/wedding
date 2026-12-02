// The couple's accommodation decisions (lodging.ts). Only in the database: the
// Google Sheet copies the guests' answers, not this planning. Server-only.
import "server-only";
import { randomUUID } from "node:crypto";
import type { InStatement } from "@libsql/client";
import { db, dbConfigured, nowIso, type DatabaseRow } from "./db";
import type { StoreResult } from "./answers";
import { isPayer, isPlace, type LodgingRow } from "./lodging";

const str = (v: unknown) => (typeof v === "string" ? v : "");

function toRow(r: DatabaseRow): LodgingRow {
  return {
    id: str(r.id),
    answerId: str(r.answer_id) || null,
    inviteId: str(r.invite_id) || null,
    name: str(r.name),
    household: str(r.household),
    listed: Number(r.listed) === 1,
    place: isPlace(r.place) ? r.place : "",
    placeNote: str(r.place_note),
    payer: isPayer(r.payer) ? r.payer : "",
    updatedAt: str(r.updated_at),
  };
}

async function guarded<T>(what: string, fn: () => Promise<StoreResult<T>>): Promise<StoreResult<T>> {
  if (!dbConfigured()) return { ok: false, error: "not_configured" };
  try {
    return await fn();
  } catch (err) {
    console.error(`Lodging ${what} failed: ${err instanceof Error ? err.message : "unknown error"}`);
    return { ok: false, error: "failed" };
  }
}

export function listLodging(): Promise<StoreResult<LodgingRow[]>> {
  return guarded("list", async () => {
    const { rows } = await (await db()).execute("SELECT * FROM lodging ORDER BY created_at");
    return { ok: true, data: rows.map(toRow) };
  });
}

/** The fields a write may set. Column names come from this list only. */
export interface LodgingFields {
  listed?: boolean;
  place?: LodgingRow["place"];
  placeNote?: string;
  payer?: LodgingRow["payer"];
}
const COLUMN = { listed: "listed", place: "place", placeNote: "place_note", payer: "payer" } as const;
const value = (k: keyof LodgingFields, v: LodgingFields[keyof LodgingFields]) => (k === "listed" ? (v ? 1 : 0) : (v as string));

export type LodgingWrite =
  | { kind: "insert"; answerId: string | null; inviteId: string | null; name: string; household: string; fields: LodgingFields }
  | { kind: "update"; id: string; fields: LodgingFields }
  | { kind: "delete"; id: string };

function statement(w: LodgingWrite, now: string): InStatement {
  if (w.kind === "delete") return { sql: "DELETE FROM lodging WHERE id = ?", args: [w.id] };
  const keys = (Object.keys(COLUMN) as (keyof LodgingFields)[]).filter((k) => w.fields[k] !== undefined);
  if (w.kind === "update") {
    return {
      sql: `UPDATE lodging SET ${keys.map((k) => `${COLUMN[k]} = ?`).join(", ")}${keys.length ? ", " : ""}updated_at = ? WHERE id = ?`,
      args: [...keys.map((k) => value(k, w.fields[k])), now, w.id],
    };
  }
  const f = w.fields;
  return {
    sql: `INSERT INTO lodging (id, created_at, updated_at, answer_id, invite_id, name, household, listed, place, place_note, payer)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [randomUUID(), now, now, w.answerId, w.inviteId, w.name, w.household, f.listed === false ? 0 : 1, f.place ?? "", f.placeNote ?? "", f.payer ?? ""],
  };
}

/** Writes all at once: a household's change lands whole or not at all. */
export function writeLodging(writes: LodgingWrite[]): Promise<StoreResult<number>> {
  return guarded("write", async () => {
    if (!writes.length) return { ok: true, data: 0 };
    const now = nowIso();
    const results = await (await db()).batch(writes.map((w) => statement(w, now)), "write");
    return { ok: true, data: results.reduce((n, r) => n + r.rowsAffected, 0) };
  });
}
