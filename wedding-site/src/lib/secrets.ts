// Small crypto pieces shared by the admin login, the RSVP code and the test-site gate. Server-only.
import "server-only";
import { createHash } from "node:crypto";

/** SHA-256 of a string (UTF-8) or bytes. Hashing both sides first gives timingSafeEqual equal lengths. */
export const sha256 = (value: string | Buffer): Buffer => createHash("sha256").update(value).digest();

/** Shortest ADMIN_SESSION_SECRET accepted. */
const MIN_SECRET = 32;

/** ADMIN_SESSION_SECRET, which signs the admin and RSVP cookies; null when it is missing or too short. */
export function sessionSecret(): string | null {
  const s = process.env.ADMIN_SESSION_SECRET ?? "";
  return s.length >= MIN_SECRET ? s : null;
}
