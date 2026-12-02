// Refreshing the static guest pages after a content save. On the public and test
// projects the admin runs in the same deployment, so revalidatePath is enough. The
// admin project (ADMIN_ONLY) is a separate Vercel deployment with its own cache: it
// asks the public project to refresh through /api/revalidate, signed with
// REVALIDATE_SECRET, which both projects share. Server-only.
import "server-only";
import { timingSafeEqual } from "node:crypto";
import { revalidatePath } from "next/cache";
import { sha256 } from "./secrets";
import { logError } from "./log";

/** Shortest REVALIDATE_SECRET accepted, as for the session secret. */
const MIN_SECRET = 32;
const TIMEOUT_MS = 8000;

function refreshSecret(): string | null {
  const s = process.env.REVALIDATE_SECRET ?? "";
  return s.length >= MIN_SECRET ? s : null;
}

/**
 * The guest pages are static: rebuild them (and the calendar file) on the next visit. The
 * layout covers them all; the calendar file, a route handler, and /rsvp, with its own
 * revalidate, are named as well in case the layout doesn't reach them on Vercel.
 * A fixed list: callers never choose what is refreshed.
 */
export function refreshGuestPagesHere(): void {
  revalidatePath("/", "layout");
  revalidatePath("/svadba.ics");
  revalidatePath("/rsvp");
}

/** Whether an `Authorization: Bearer …` header carries REVALIDATE_SECRET. False while it isn't set. */
export function refreshAuthorized(header: string | null): boolean {
  const secret = refreshSecret();
  if (!secret || !header?.startsWith("Bearer ")) return false;
  return timingSafeEqual(sha256(header.slice(7)), sha256(secret));
}

/**
 * Refreshes the guest pages wherever guests see them. False when the public project
 * couldn't be reached from the admin project: the save stands, but guests keep the
 * previous version until the next save or deploy.
 */
export async function refreshGuestSite(): Promise<boolean> {
  refreshGuestPagesHere();
  if (process.env.ADMIN_ONLY !== "1") return true;
  const site = (process.env.NEXT_PUBLIC_SITE_URL ?? "").replace(/\/$/, "");
  const secret = refreshSecret();
  if (!site.startsWith("https://") || !secret) {
    logError("guest refresh", new Error("NEXT_PUBLIC_SITE_URL (https) or REVALIDATE_SECRET is not set"));
    return false;
  }
  try {
    const response = await fetch(`${site}/api/revalidate`, {
      method: "POST",
      headers: { Authorization: `Bearer ${secret}` },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (response.ok) return true;
    logError("guest refresh", new Error(`public site answered ${response.status}`));
  } catch (err) {
    logError("guest refresh", err);
  }
  return false;
}
