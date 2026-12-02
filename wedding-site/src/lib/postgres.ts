import "server-only";
import type { InStatement } from "@libsql/client";
import { Pool, type PoolClient } from "pg";
import type { Database, DatabaseResult } from "./db";
import { postgresConnectionOptions } from "./supabase-connection";

export function postgresConfigured(): boolean {
  // An invalid, nonempty secret should fail closed instead of silently routing
  // writes back to the old database. Local builds strip Vercel's redaction marker.
  return Boolean(process.env.SUPABASE_DATABASE_URL);
}

let database: Database | undefined;

export function postgresDatabase(): Database {
  if (database) return database;
  const connectionString = process.env.SUPABASE_DATABASE_URL;
  // Same fallback as next.config.ts, which freezes the variant into every build.
  const variant = process.env.SITE_VARIANT || "public";
  if (!connectionString || (variant !== "public" && variant !== "test")) {
    throw new Error("Invalid wedding Postgres configuration");
  }
  const schema = variant === "public" ? "wedding_public" : "wedding_test";
  const pool = new Pool({
    ...postgresConnectionOptions(connectionString, schema, process.env.NODE_ENV !== "production"),
    max: 1,
    connectionTimeoutMillis: 8_000,
    query_timeout: 10_000,
    idleTimeoutMillis: 10_000,
    allowExitOnIdle: true,
  });
  pool.on("error", () => console.error("Wedding Postgres: idle connection lost"));

  async function transaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
    let client: PoolClient | undefined;
    try {
      client = await pool.connect();
      await client.query("BEGIN");
      // Supavisor can assign a different connection for each transaction.
      await client.query(`SET LOCAL search_path TO ${schema}, pg_catalog`);
      await client.query("SET LOCAL statement_timeout = '8s'");
      const result = await work(client);
      await client.query("COMMIT");
      client.release();
      return result;
    } catch (error) {
      // Discard the connection on failure. Closing it also rolls back open work.
      client?.release(true);
      const code = (error as { code?: string } | null)?.code;
      throw new Error(`Wedding Postgres request failed${code && /^[0-9A-Z]{5}$/.test(code) ? ` (${code})` : ""}`);
    }
  }

  database = {
    execute: (statement) => transaction((client) => execute(client, statement)),
    batch: (statements) => transaction(async (client) => {
      const results: DatabaseResult[] = [];
      for (const statement of statements) results.push(await execute(client, statement));
      return results;
    }),
    close: () => pool.end(),
  };
  return database;
}

// The shared stores use positional `?` markers in static SQL. Bind every value
// through the driver, including imported guest text. Never use named bindings here.
async function execute(client: PoolClient, statement: InStatement): Promise<DatabaseResult> {
  const sql = typeof statement === "string" ? statement : statement.sql;
  const args = typeof statement === "string" ? [] : statement.args ?? [];
  if (!Array.isArray(args)) throw new Error("Postgres requires positional parameters");
  let parameter = 0;
  const result = await client.query(sql.replaceAll("?", () => `$${++parameter}`), args);
  return {
    rows: result.rows.map((row) => Object.fromEntries(Object.entries(row).map(([key, value]) => [key, value instanceof Date ? value.toISOString() : value]))),
    rowsAffected: result.rowCount ?? 0,
  };
}

export const updatedAtSql = () => postgresConfigured() ? "GREATEST(?, updated_at + interval '1 millisecond')" : "?";
export const validPostgresVersion = (value: string) => !postgresConfigured() ||
  (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) && !Number.isNaN(Date.parse(value)));
