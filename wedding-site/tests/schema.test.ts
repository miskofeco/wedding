// The schema is written twice: SQLite (SCHEMA and MIGRATIONS in src/lib/db.ts) for local use and tests,
// and Postgres (supabase/migrations/*.sql) for the deployed sites. This fails when a table or column is in
// one and not the other. Column types and checks differ by dialect, so only the names are compared.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "svadba-schema-"));
process.env.LOCAL_DATABASE_URL = `file:${join(dir, "test.db")}`;
const { db } = await import("../src/lib/db.ts");

test.after(async () => {
  (await db()).close();
  rmSync(dir, { recursive: true, force: true });
});

type Schema = Map<string, Set<string>>;

/** Tables and columns after SQLite has run SCHEMA and every migration. */
async function sqliteSchema(): Promise<Schema> {
  const conn = await db();
  const { rows } = await conn.execute("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'");
  const schema: Schema = new Map();
  for (const { name } of rows) {
    const columns = await conn.execute(`PRAGMA table_info(${String(name)})`);
    schema.set(String(name), new Set(columns.rows.map((c) => String(c.name))));
  }
  return schema;
}

/**
 * Tables and columns from the Postgres migrations, read line by line: `create table %1$I.<name> (` opens a
 * table whose columns follow one per line until `)`, and `alter table %1$I.<name>` is followed by
 * `add column <name>` lines. Checks such as `in ('a', 'b')` hold commas, so lines are not split on them.
 */
function postgresSchema(): Schema {
  const folder = new URL("../supabase/migrations/", import.meta.url);
  const schema: Schema = new Map();
  for (const file of readdirSync(folder).filter((f) => f.endsWith(".sql")).sort()) {
    let creating: Set<string> | null = null;
    let altering: Set<string> | null = null;
    for (const raw of readFileSync(new URL(file, folder), "utf8").split("\n")) {
      const line = raw.trim();
      const create = /^create table %1\$I\.(\w+) \($/i.exec(line);
      const alter = /^alter table %1\$I\.(\w+)$/i.exec(line);
      if (create) {
        creating = new Set();
        schema.set(create[1], creating);
      } else if (alter) {
        altering = schema.get(alter[1]) ?? null;
        assert.ok(altering, `${file}: alters ${alter[1]} before it is created`);
      } else if (creating) {
        if (/^\);?$/.test(line)) creating = null;
        else creating.add(/^(\w+)\s/.exec(line)![1]);
      } else if (altering) {
        const add = /^add column (\w+)\s/i.exec(line);
        if (add) altering.add(add[1]);
        else altering = null;
      }
    }
  }
  return schema;
}

const sorted = (names: Iterable<string>) => [...names].sort();

test("SQLite and the Postgres migrations have the same tables and columns", async () => {
  const sqlite = await sqliteSchema();
  const postgres = postgresSchema();
  // Guards the parser: a migration it misread would otherwise compare as an empty match.
  assert.deepEqual(sorted(postgres.keys()), ["answers", "content", "invites", "lodging", "login_attempts", "settled"]);

  assert.deepEqual(sorted(sqlite.keys()), sorted(postgres.keys()), "tables");
  for (const [table, columns] of postgres) {
    assert.deepEqual(sorted(sqlite.get(table)!), sorted(columns), `columns of ${table}`);
  }
});
