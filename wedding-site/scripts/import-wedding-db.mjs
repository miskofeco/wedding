// One-time import. Sources are read-only and no personal data is logged.
import { createClient } from "@libsql/client";
import { Client } from "pg";
import { parseArgs } from "node:util";
import { postgresConnectionOptions } from "../src/lib/supabase-connection.ts";

const { values } = parseArgs({ options: {
  env: { type: "string" },
  site: { type: "string" },
  apply: { type: "boolean" },
  "include-sheet-only": { type: "boolean" },
} });
if (values.env) process.loadEnvFile(values.env);
const site = values.site;
if (site !== "public" && site !== "test") throw new Error("Specify --site=public or --site=test");
const schema = `wedding_${site}`;

class ImportError extends Error {}
const text = (value) => String(value ?? "");
const date = (value, label) => {
  const parsed = new Date(text(value));
  if (!Number.isFinite(parsed.valueOf())) throw new ImportError(`Invalid ${label} timestamp. Review the source row before importing.`);
  return parsed.toISOString();
};
const list = (value) => {
  if (value == null || value === "") return [];
  const parsed = Array.isArray(value) ? value : JSON.parse(text(value));
  if (!Array.isArray(parsed)) throw new ImportError("Invalid source list. Review the source before importing.");
  return parsed;
};
const key = (value, label) => {
  const id = text(value).trim();
  if (!/^[\da-f-]{36}$/i.test(id)) throw new ImportError(`Missing or invalid ${label} ID. Review the source row before importing.`);
  return id;
};

const columns = {
  invites: "id created_at updated_at household members expected side grp contact note reminded_at",
  answers: "id submitted_at updated_at source submission name attending guests party kids dietary message invite_id diets stay",
  content: "key value updated_at",
};

function invite(row) {
  const created = date(row.created_at, "invitation creation");
  return [key(row.id, "invite"), created, date(row.updated_at || created, "invitation update"), text(row.household),
    JSON.stringify(list(row.members).map(text)), Math.max(1, Number(row.expected) || 1),
    ["bride", "groom", "both"].includes(row.side) ? row.side : "both", text(row.grp), text(row.contact), text(row.note),
    row.reminded_at ? date(row.reminded_at, "invitation reminder") : null];
}

function answer(row, inviteIds) {
  const submitted = date(row.submitted_at, "RSVP submission");
  const attending = Number(row.attending) === 1;
  const party = attending ? list(row.party).map(text) : [];
  if (attending && !party.length) party.push(text(row.name));
  return [key(row.id, "answer"), submitted, date(row.updated_at || submitted, "RSVP update"), row.source === "admin" ? "admin" : "web",
    text(row.submission) || null, text(row.name), Number(attending), party.length, JSON.stringify(party), JSON.stringify(list(row.kids)),
    text(row.dietary), text(row.message), inviteIds.has(row.invite_id) ? row.invite_id : null, JSON.stringify(list(row.diets)),
    ["yes", "no"].includes(row.stay) ? row.stay : ""];
}

async function readLegacyDb(url, authToken) {
  const client = createClient({ url, authToken });
  try {
    // One snapshot of the three stores. Tombstones distinguish pending deletes from Sheet-only rows.
    const [invites, answers, content] = await client.batch(["SELECT * FROM invites", "SELECT * FROM answers", "SELECT * FROM content"], "read");
    return { invites: invites.rows, answers: answers.rows, content: content.rows };
  } finally {
    client.close();
  }
}

async function readSheet(url, secret) {
  if (new URL(url).origin !== "https://script.google.com") throw new ImportError("Use the configured Google Apps Script deployment URL.");
  const read = async (table) => {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action: "list", table, secret }),
      signal: AbortSignal.timeout(15_000),
    });
    const body = await res.json().catch(() => null);
    if (!res.ok || body?.ok !== true || !Array.isArray(body.rows)) throw new ImportError(`Google Sheet ${table} read failed.`);
    return body.rows;
  };
  const invites = (await read("invites")).map((r) => ({ ...r, created_at: r.createdAt, updated_at: r.updatedAt, grp: r.group, reminded_at: r.remindedAt }));
  const answers = (await read("answers")).map((r) => ({ ...r, submitted_at: r.submittedAt, updated_at: r.updatedAt, invite_id: r.invite }));
  return { invites, answers };
}

function sheetOnly(table, source, sheet) {
  const old = new Set(source[table].map(({ id }) => id));
  const submissions = table === "answers" ? new Set(source.answers.map((r) => r.submission).filter(Boolean)) : new Set();
  return (sheet?.[table] ?? []).filter(({ id, submission }) => !old.has(id) && !submissions.has(submission));
}

function checkUnique(rows, position, label) {
  const populated = rows.map((row) => row[position]).filter(Boolean);
  if (new Set(populated).size !== populated.length) throw new ImportError(`Duplicate ${label} in import. Review the source rows first.`);
}

async function plan() {
  const { TURSO_DATABASE_URL: dbUrl, TURSO_AUTH_TOKEN: token, RSVP_SHEET_URL: sheetUrl, RSVP_SHEET_SECRET: secret } = process.env;
  if (!dbUrl && !sheetUrl) throw new ImportError("Provide a legacy database URL or Google Apps Script URL in the import environment file.");
  if (dbUrl === "[SENSITIVE]" || token === "[SENSITIVE]" || sheetUrl === "[SENSITIVE]" || secret === "[SENSITIVE]") {
    throw new ImportError("The import requires the actual source credentials, not redacted Vercel placeholders.");
  }
  if (Boolean(sheetUrl) !== Boolean(secret)) throw new ImportError("Google Sheet import needs both RSVP_SHEET_URL and RSVP_SHEET_SECRET.");
  const source = dbUrl ? await readLegacyDb(dbUrl, token) : { invites: [], answers: [], content: [] };
  const sheet = sheetUrl ? await readSheet(sheetUrl, secret) : null;
  const extraInvites = sheetOnly("invites", source, sheet);
  const extraAnswers = sheetOnly("answers", source, sheet);
  const include = values["include-sheet-only"];
  console.log(`Legacy database: ${source.invites.filter((r) => !r.deleted_at).length} live invitations, ${source.answers.filter((r) => !r.deleted_at).length} live RSVPs, ${source.content.length} content/settings rows.`);
  if (sheet) console.log(`Google Sheet: ${sheet.invites.length} invitations, ${sheet.answers.length} RSVPs. Sheet-only candidates: ${extraInvites.length} invitations, ${extraAnswers.length} RSVPs.`);
  if (values.apply && !include && (extraInvites.length || extraAnswers.length)) {
    throw new ImportError("Review the Sheet-only candidates and rerun with --include-sheet-only to include them, or leave the Sheet out of the database import.");
  }
  const invites = [...source.invites.filter((r) => !r.deleted_at), ...(include ? extraInvites : [])].map(invite);
  const inviteIds = new Set(invites.map(([id]) => id));
  const rawAnswers = [...source.answers.filter((r) => !r.deleted_at), ...(include ? extraAnswers : [])];
  const answers = rawAnswers.map((r) => answer(r, inviteIds));
  const unlinked = rawAnswers.filter((r) => r.invite_id && !inviteIds.has(r.invite_id)).length;
  if (unlinked) console.log(`${unlinked} RSVPs reference a missing invitation and will go back to matching by name.`);
  const content = source.content.map((r) => [text(r.key), text(r.value), date(r.updated_at, "content update")]);
  checkUnique(invites, 0, "invitation IDs");
  checkUnique(answers, 0, "RSVP IDs");
  checkUnique(answers, 4, "RSVP submission keys");
  return { invites, answers, content };
}

async function apply(data) {
  let connection;
  try {
    connection = postgresConnectionOptions(process.env.SUPABASE_DATABASE_URL, schema, true);
  } catch {
    throw new ImportError(`Use a PostgreSQL connection URL for the ${schema}_app role.`);
  }
  const client = new Client({ ...connection, connectionTimeoutMillis: 10_000 });
  await client.connect();
  try {
    await client.query("BEGIN");
    // Run before deploying. Exclusive writes allow a clean check without overwriting newer edits.
    await client.query(`LOCK TABLE ${schema}.invites, ${schema}.answers, ${schema}.content IN SHARE ROW EXCLUSIVE MODE`);
    for (const [table, rows] of Object.entries(data)) {
      const fields = columns[table].split(" ");
      const placeholders = fields.map((_, i) => `$${i + 1}`).join(", ");
      const existing = (await client.query(`SELECT count(*)::int AS n FROM ${schema}.${table}`)).rows[0].n;
      if (existing !== 0) throw new ImportError(`Destination ${table} already has data. Review it before rerunning.`);
      for (const row of rows) await client.query(`INSERT INTO ${schema}.${table} (${fields.join(", ")}) VALUES (${placeholders})`, row);
      const inserted = (await client.query(`SELECT count(*)::int AS n FROM ${schema}.${table}`)).rows[0].n;
      if (inserted !== rows.length) throw new ImportError(`Destination ${table} count did not match the import plan.`);
    }
    await client.query("COMMIT");
  } finally {
    await client.end();
  }
}

try {
  const data = await plan();
  const counts = `${data.invites.length} invitations, ${data.answers.length} RSVPs, ${data.content.length} content/settings rows`;
  if (values.apply) {
    if (!process.env.SUPABASE_DATABASE_URL) throw new ImportError("Set SUPABASE_DATABASE_URL for the import destination.");
    await apply(data);
    console.log(`Imported and verified ${counts} in ${schema}.`);
  } else console.log(`Dry run for ${schema}: ${counts}. No writes made.`);
} catch (error) {
  const code = error?.code;
  console.error(error instanceof ImportError ? error.message : `Import failed${typeof code === "string" && /^[A-Z0-9_]+$/.test(code) ? ` (${code})` : ""}. Verify the database/Sheet connection and source formats.`);
  process.exitCode = 1;
}
