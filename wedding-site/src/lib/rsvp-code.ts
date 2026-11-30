// The shared code printed on the invitation. Only someone holding the
// invitation can answer. The code lives in the server-only RSVP_CODE setting;
// without a valid one the form refuses every answer instead of opening up.
// Server-only.
import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { createAttemptLimiter } from "./attempts";
import { dbConfigured } from "./db";

/** Shortest code accepted, counted after normalising. */
export const MIN_CODE = 6;

/** Case, spaces, dashes and diacritics don't matter: „zlatník-2027“ is „ZLATNIK2027“. */
export function normalizeCode(value: unknown): string {
  if (typeof value !== "string") return "";
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[\s-]+/g, "")
    .toUpperCase()
    .slice(0, 64);
}

/** The normalised code from the setting, or null when it is missing or too short. */
export function configuredCode(raw: string | undefined = process.env.RSVP_CODE): string | null {
  const code = normalizeCode(raw);
  return code.length >= MIN_CODE ? code : null;
}

const digest = (s: string) => createHash("sha256").update(s, "utf8").digest();

/** True when what the guest typed is the code, compared in constant time. */
export function codeMatches(typed: unknown, expected: string): boolean {
  return timingSafeEqual(digest(normalizeCode(typed)), digest(expected));
}

// Guesses per address, counted in the database so every server instance shares the count; the right code
// resets it. Keyed apart from admin logins, same 15-minute window, so neither prunes the other early.
export const CODE_TRIES = 10;
const tries = createAttemptLimiter(CODE_TRIES, 15 * 60 * 1000);

export type CodeCheck = "ok" | "wrong" | "blocked" | "unavailable";

/**
 * Checks the code a guest typed. "unavailable" when no code is set up or there is no database to count
 * guesses in: the form then refuses rather than accepts everyone. "blocked" refuses even the right code
 * until the window ends. Database errors are thrown to the caller.
 */
export async function checkCode(typed: unknown, ip: string, expected = configuredCode()): Promise<CodeCheck> {
  if (!expected || !dbConfigured()) return "unavailable";
  const key = `rsvp:${ip}`;
  if (!(await tries.attempt(key))) return "blocked";
  if (!codeMatches(typed, expected)) return "wrong";
  await tries.clear(key);
  return "ok";
}
