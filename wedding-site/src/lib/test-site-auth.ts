import "server-only";
import { timingSafeEqual } from "node:crypto";
import { sha256 } from "./secrets";

/** Browser HTTP Basic authentication for the entire test deployment. */
export function testSiteAuthorized(authorization: string | null, password: string): boolean {
  if (password.length < 16 || !authorization || authorization.length > 4096) return false;
  const match = /^Basic ([A-Za-z0-9+/]+={0,2})$/i.exec(authorization);
  if (!match) return false;
  const supplied = Buffer.from(match[1], "base64");
  return timingSafeEqual(sha256(supplied), sha256(`test:${password}`));
}
