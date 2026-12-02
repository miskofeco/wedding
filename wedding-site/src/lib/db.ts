// Supabase Postgres for deployed sites, SQLite for local development and tests.
import "server-only";
import type { Client, InStatement } from "@libsql/client";
import { postgresConfigured, postgresDatabase } from "./postgres";

const LOCAL_URL = "file:.data/svadba.db";

function localUrl(): string | null {
  if (process.env.NODE_ENV === "production") return null;
  const url = process.env.LOCAL_DATABASE_URL || LOCAL_URL;
  return url.startsWith("file:") ? url : null;
}

export function dbConfigured(): boolean {
  return postgresConfigured() || localUrl() !== null;
}

// Tables are created on first use. New columns go in MIGRATIONS (append only), never by editing SCHEMA.
// This is the SQLite copy of the schema. The deployed Postgres one is in supabase/migrations/*.sql: a table
// or column change goes in a new migration there too. tests/schema.test.ts fails when the two differ.
const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS answers (
    id TEXT PRIMARY KEY,
    submitted_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    source TEXT NOT NULL,
    submission TEXT,
    name TEXT NOT NULL,
    attending INTEGER NOT NULL,
    guests INTEGER NOT NULL,
    party TEXT NOT NULL,
    kids TEXT NOT NULL,
    dietary TEXT NOT NULL,
    message TEXT NOT NULL,
    invite_id TEXT,
    deleted_at TEXT,
    sheet_pending INTEGER NOT NULL DEFAULT 1
  )`,
  // Deleted answers have no key (answers.ts), so this holds the live ones only.
  "CREATE UNIQUE INDEX IF NOT EXISTS answers_submission ON answers(submission) WHERE submission IS NOT NULL",
  `CREATE TABLE IF NOT EXISTS invites (
    id TEXT PRIMARY KEY,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    household TEXT NOT NULL,
    members TEXT NOT NULL,
    expected INTEGER NOT NULL,
    side TEXT NOT NULL,
    grp TEXT NOT NULL,
    contact TEXT NOT NULL,
    note TEXT NOT NULL,
    reminded_at TEXT,
    deleted_at TEXT,
    sheet_pending INTEGER NOT NULL DEFAULT 1
  )`,
  // The parts edited in „Obsah webu“, and the sign-out cut-off (auth.ts); content.ts skips keys it doesn't know.
  `CREATE TABLE IF NOT EXISTS content (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  // Login tries per address (attempts.ts): key is a SHA-256 of the IP, since the window start in ms.
  `CREATE TABLE IF NOT EXISTS login_attempts (
    key TEXT PRIMARY KEY,
    count INTEGER NOT NULL,
    since INTEGER NOT NULL
  )`,
  // Accommodation planned by the couple (lodging.ts): one row per decision about one person.
  // place: '', 'hlinne', 'zlatnik', 'other'; payer: '', 'us', 'guest'; listed 0 = removed from the list.
  `CREATE TABLE IF NOT EXISTS lodging (
    id TEXT PRIMARY KEY,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    answer_id TEXT,
    invite_id TEXT,
    name TEXT NOT NULL,
    household TEXT NOT NULL,
    listed INTEGER NOT NULL DEFAULT 1,
    place TEXT NOT NULL DEFAULT '',
    place_note TEXT NOT NULL DEFAULT '',
    payer TEXT NOT NULL DEFAULT ''
  )`,
];
const MIGRATIONS: string[] = [
  // Answers deleted before deleting cleared the key give it up too.
  "UPDATE answers SET submission = NULL WHERE deleted_at IS NOT NULL",
  // One diet note per guest (JSON, same order as `party`); older answers keep only `dietary`.
  "ALTER TABLE answers ADD COLUMN diets TEXT NOT NULL DEFAULT '[]'",
  // Non-binding interest in the guesthouse held for guests: 'yes', 'no' or '' (not answered).
  "ALTER TABLE answers ADD COLUMN stay TEXT NOT NULL DEFAULT ''",
  // Potential invitations and people (records.ts `Invite`): left out of the counts until confirmed.
  "ALTER TABLE invites ADD COLUMN potential INTEGER NOT NULL DEFAULT 0",
  "ALTER TABLE invites ADD COLUMN potential_members TEXT NOT NULL DEFAULT '[]'",
  "ALTER TABLE invites ADD COLUMN potential_slots INTEGER NOT NULL DEFAULT 0",
  // Who in an answer the couple doesn't count (JSON names, `StoredAnswer.excluded`), and how it stands against
  // newer answers (records.ts `Standing`; `kept_at`: when it was restored).
  "ALTER TABLE answers ADD COLUMN uncounted TEXT NOT NULL DEFAULT '[]'",
  "ALTER TABLE answers ADD COLUMN standing TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE answers ADD COLUMN kept_at TEXT",
  // Reviews marked as settled (settled.ts): the review's key and the stamp of the answers it was settled at.
  `CREATE TABLE IF NOT EXISTS settled (
    key TEXT PRIMARY KEY,
    stamp TEXT NOT NULL,
    settled_at TEXT NOT NULL
  )`,
  // What happened, by whom (activity.ts). No names, addresses or answers: only record ids, resolved when shown.
  `CREATE TABLE IF NOT EXISTS activity (
    id TEXT PRIMARY KEY,
    at TEXT NOT NULL,
    actor TEXT NOT NULL,
    action TEXT NOT NULL,
    target TEXT NOT NULL DEFAULT '',
    detail TEXT NOT NULL DEFAULT ''
  )`,
  "CREATE INDEX IF NOT EXISTS activity_at ON activity(at)",
];

let client: Promise<Client> | null = null;

async function open(): Promise<Client> {
  const url = localUrl();
  if (!url) throw new Error("Database is not configured (SUPABASE_DATABASE_URL)");
  const { mkdirSync } = await import("node:fs");
  mkdirSync(".data", { recursive: true });
  const db = (await import("@libsql/client/sqlite3")).createClient({ url });
  await db.batch(SCHEMA, "write");
  await migrate(db, MIGRATIONS);
  return db;
}

/** Runs the migrations the database hasn't seen yet; `user_version` counts the ones done. */
export async function migrate(db: Client, migrations: readonly string[]): Promise<void> {
  if (migrations.length === 0) return;
  const { rows } = await db.execute("PRAGMA user_version");
  const version = Number(rows[0]?.user_version ?? 0);
  for (let i = version; i < migrations.length; i++) {
    try {
      await db.batch([migrations[i], `PRAGMA user_version = ${i + 1}`], "write");
    } catch (err) {
      // Another server instance starting at the same time ran it first (e.g. "duplicate column"): go on from there.
      const now = Number((await db.execute("PRAGMA user_version")).rows[0]?.user_version ?? 0);
      if (now <= i) throw err;
      i = now - 1;
    }
  }
}

export type DatabaseRow = Record<string, unknown>;
export type DatabaseResult = { rows: DatabaseRow[]; rowsAffected: number };
export interface Database {
  execute(statement: InStatement): Promise<DatabaseResult>;
  batch(statements: InStatement[], mode: "write"): Promise<DatabaseResult[]>;
  close(): void | Promise<void>;
}

/** Local SQLite initializes on first access. Postgres uses versioned migrations. */
export async function db(): Promise<Database> {
  if (postgresConfigured()) return postgresDatabase();
  client ??= open().catch((err) => {
    client = null; // try again on the next request
    throw err;
  });
  return client;
}

export async function run(statements: InStatement[]): Promise<void> {
  await (await db()).batch(statements, "write");
}

export const nowIso = () => new Date().toISOString();
