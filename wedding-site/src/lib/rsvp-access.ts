// Entry to /rsvp: a guest types the invitation code once (rsvp-code.ts) and gets an
// HttpOnly cookie, limited to /rsvp, that opens the form. The token is an HMAC of the
// current code under ADMIN_SESSION_SECRET, so changing RSVP_CODE locks everyone out
// again, and no one can make a token without the server secret. Server-only.
import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { configuredCode } from "./rsvp-code";

const COOKIE = "bm_rsvp";
// Only /rsvp and its action read it; the other guest pages never receive it.
const COOKIE_PATH = "/rsvp";
const MAX_AGE_S = 60 * 60 * 24 * 180; // until well after the wedding

function accessSecret(): string | null {
  const s = process.env.ADMIN_SESSION_SECRET ?? "";
  return s.length >= 32 ? s : null;
}

/** `rsvp.<signature>`: never shaped like an admin token (session.ts), so neither passes for the other. */
export function createAccessToken(secret: string, code: string): string {
  return `rsvp.${createHmac("sha256", secret).update(`rsvp-access:${code}`).digest("base64url")}`;
}

export function accessTokenValid(token: string, secret: string, code: string): boolean {
  const given = Buffer.from(token);
  const expected = Buffer.from(createAccessToken(secret, code));
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** False without a valid RSVP_CODE or ADMIN_SESSION_SECRET: then nobody gets in. */
export function rsvpAccessConfigured(): boolean {
  return configuredCode() !== null && accessSecret() !== null;
}

export async function hasRsvpAccess(): Promise<boolean> {
  const secret = accessSecret();
  const code = configuredCode();
  const value = (await cookies()).get(COOKIE)?.value;
  if (!secret || !code || !value) return false;
  return accessTokenValid(value, secret, code);
}

/** Call only after checkCode() said "ok". */
export async function grantRsvpAccess(): Promise<void> {
  const secret = accessSecret();
  const code = configuredCode();
  if (!secret || !code) throw new Error("RSVP_CODE or ADMIN_SESSION_SECRET is missing or too short");
  (await cookies()).set(COOKIE, createAccessToken(secret, code), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    // Lax, not strict: guests open the link from a chat app, and strict would hide the cookie on that first visit.
    sameSite: "lax",
    path: COOKIE_PATH,
    maxAge: MAX_AGE_S,
  });
}
