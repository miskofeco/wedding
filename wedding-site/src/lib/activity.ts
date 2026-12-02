// The activity log: every admin change and every guest step on /rsvp, for /admin/aktivita.
// Stores who (an admin's username, or just „guest“), what, when, and a record id. Never a name, an
// address or an answer's content, so the log adds no personal data: ids are resolved to names only
// while the record exists. Writing never fails the action it records. Server-only.
import "server-only";
import { randomUUID } from "node:crypto";
import { db, dbConfigured, nowIso } from "./db";
import { logError } from "./log";
import type { AdminUser } from "./session";

export type Actor = AdminUser | "guest" | "unknown";

/** Every logged action, with how the log names it. */
export const ACTIONS = {
  login: "Prihlásenie",
  "login.failed": "Neúspešné prihlásenie",
  logout: "Odhlásenie",
  "sessions.revoke": "Odhlásené ostatné zariadenia",
  "answer.create": "Pridaná odpoveď",
  "answer.update": "Upravená odpoveď",
  "answer.delete": "Zmazaná odpoveď",
  "answer.diet": "Upravená strava",
  "answer.assign": "Priradená pozvánka",
  "answer.unassign": "Odobratá pozvánka",
  "answer.count": "Osoba sa znova počíta",
  "answer.uncount": "Osoba sa nepočíta",
  "answer.keep": "Odpoveď vrátená",
  "answer.keep_only": "Ponechaná jediná odpoveď",
  "review.settle": "Kontrola vyriešená",
  "review.reopen": "Vrátené na kontrolu",
  "invite.create": "Nová pozvánka",
  "invite.update": "Upravená pozvánka",
  "invite.add_people": "Pridaní ľudia na pozvánku",
  "invite.bulk": "Vložený zoznam pozvánok",
  "invite.delete": "Zmazaná pozvánka",
  "invite.remind": "Pripomenuté",
  "invite.unremind": "Zrušené pripomenutie",
  "invite.potential": "Presunuté medzi nepozvaných",
  "invite.active": "Presunuté medzi aktívne",
  "lodging.update": "Zmenené ubytovanie",
  "lodging.add": "Pridané ubytovanie",
  "lodging.remove": "Odobraté z ubytovania",
  "lodging.guest": "Pridaný hosť na ubytovanie",
  "sheet.sync": "Synchronizovaná tabuľka",
  "content.save": "Zverejnený obsah webu",
  "content.reset": "Obsah webu vrátený na pôvodný",
  "rsvp.unlock": "Zadaný správny kód",
  "rsvp.wrong_code": "Nesprávny kód",
  "rsvp.submit": "Odoslaná odpoveď",
} as const;
export type Action = keyof typeof ACTIONS;

export interface ActivityEntry {
  id: string;
  at: string;
  actor: Actor;
  action: Action;
  target: string;
  detail: string;
}

/**
 * Adds one line to the log. `target` is a record id, `detail` a short note without names
 * (a count, „áno · 3“). A failure is logged to the server and swallowed.
 */
export async function logActivity(actor: Actor, action: Action, target = "", detail = ""): Promise<void> {
  if (!dbConfigured()) return;
  try {
    await (await db()).execute({
      sql: "INSERT INTO activity (id, at, actor, action, target, detail) VALUES (?, ?, ?, ?, ?, ?)",
      args: [randomUUID(), nowIso(), actor, action, target.slice(0, 80), detail.slice(0, 200)],
    });
  } catch (err) {
    logError("Activity not logged", err);
  }
}

const isAction = (v: string): v is Action => Object.hasOwn(ACTIONS, v);

/** The newest `limit` entries, newest first; null when the log can't be read (e.g. the table is missing). */
export async function listActivity(limit = 500): Promise<ActivityEntry[] | null> {
  if (!dbConfigured()) return [];
  try {
    const { rows } = await (await db()).execute({
      sql: "SELECT id, at, actor, action, target, detail FROM activity ORDER BY at DESC LIMIT ?",
      args: [limit],
    });
    return rows
      .map((r) => ({
        id: String(r.id),
        at: new Date(String(r.at)).toISOString(),
        actor: String(r.actor) as Actor,
        action: String(r.action) as Action,
        target: String(r.target ?? ""),
        detail: String(r.detail ?? ""),
      }))
      .filter((e) => isAction(e.action));
  } catch (err) {
    logError("Activity unavailable", err);
    return null;
  }
}
