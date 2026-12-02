// The admin login token: `admin.<issued>.<expires>.<password fingerprint>.<user>.<signature>`.
// The fingerprint ties the token to the current ADMIN_PASSWORD, so changing the
// password signs everyone out. Rotating ADMIN_SESSION_SECRET does the same, and
// „Odhlásiť všetky zariadenia“ sets a cut-off that tokens issued earlier fail (auth.ts).
// Pure functions (no Next.js), so the tests can run them. Server-only.
import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

const sign = (payload: string, secret: string) => createHmac("sha256", secret).update(payload).digest("base64url");
const fingerprint = (password: string, secret: string) => sign(`password:${password}`, secret).slice(0, 16);

/** Who may sign in to /admin. Not secret; the shared ADMIN_PASSWORD is the lock. */
export const ADMIN_USERS = ["baska", "misko"] as const;
export type AdminUser = (typeof ADMIN_USERS)[number];
/** How the admin writes each name. */
export const ADMIN_NAMES: Record<AdminUser, string> = { baska: "Baška", misko: "Miško" };
export const isAdminUser = (v: string): v is AdminUser => (ADMIN_USERS as readonly string[]).includes(v);

/** Times in seconds. */
export function createToken(secret: string, password: string, issuedAt: number, expiresAt: number, user: AdminUser): string {
  const payload = `admin.${issuedAt}.${expiresAt}.${fingerprint(password, secret)}.${user}`;
  return `${payload}.${sign(payload, secret)}`;
}

/**
 * The signed-in user for a token this secret signed, for this password, that hasn't expired at `now`
 * and was issued at or after `notBefore` (seconds; 0 when everyone may stay signed in); otherwise null.
 */
export function verifyToken(token: string, secret: string, password: string, now: number, notBefore = 0): AdminUser | null {
  const i = token.lastIndexOf(".");
  if (i <= 0) return null;
  const payload = token.slice(0, i);
  const sig = Buffer.from(token.slice(i + 1));
  const expected = Buffer.from(sign(payload, secret));
  if (sig.length !== expected.length || !timingSafeEqual(sig, expected)) return null;
  const parts = payload.split(".");
  if (parts.length !== 5) return null; // also the older tokens, without an issue time or a user
  const [kind, issued, expires, print, user] = parts;
  const ok = kind === "admin" && Number(issued) >= notBefore && Number(expires) > now && print === fingerprint(password, secret);
  return ok && isAdminUser(user) ? user : null;
}
