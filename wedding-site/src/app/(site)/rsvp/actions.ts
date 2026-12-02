"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createAnswer } from "@/lib/answers";
import { getSiteContent } from "@/lib/content";
import { clientIp, createLimiter } from "@/lib/limit";
import { isPastDeadline, parseRsvp, submissionKey, type RsvpState } from "@/lib/rsvp";
import { checkCode, type CodeCheck } from "@/lib/rsvp-code";
import { grantRsvpAccess, hasRsvpAccess, rsvpAccessConfigured } from "@/lib/rsvp-access";
import { syncAfterWrite } from "@/lib/mirror";
import { logActivity } from "@/lib/activity";

// A household sends one answer, maybe a retry or two; ten in ten minutes from one address is a script.
const sends = createLimiter(10, 10 * 60 * 1000);
const WRONG_CODE = "Tento kód nepoznáme. Skontrolujte ho, prosím, na pozvánke.";
const TOO_MANY = "Priveľa pokusov. Skúste to, prosím, znova o 15 minút.";
const UNAVAILABLE = "Odpovedať sa zatiaľ nedá online. Dajte nám, prosím, vedieť osobne alebo telefonicky.";
const FAILED = "Kód sa nepodarilo overiť. Skúste to, prosím, o chvíľu znova.";

export interface GateState {
  error?: string;
  /** What the guest typed, so a wrong guess can be corrected rather than retyped. */
  code?: string;
}

/**
 * The door to /rsvp: checks the invitation code (RSVP_CODE, counted per address like admin logins)
 * and, when it matches, sets the access cookie and reopens the page. Never logs the code.
 */
export async function unlockRsvp(_prev: GateState, form: FormData): Promise<GateState> {
  const typed = form.get("code");
  const code = typeof typed === "string" ? typed.trim().slice(0, 64) : "";
  if (!rsvpAccessConfigured()) return { error: UNAVAILABLE, code };

  let check: CodeCheck;
  try {
    check = await checkCode(typed, clientIp(await headers()));
  } catch {
    return { error: FAILED, code };
  }
  if (check === "unavailable") return { error: UNAVAILABLE, code };
  // Not logged: once blocked, a script could write a line per request.
  if (check === "blocked") return { error: TOO_MANY, code };
  // Guests stay anonymous in the log: no code, no address. Wrong codes are capped per address (rsvp-code.ts).
  if (check === "wrong") {
    await logActivity("guest", "rsvp.wrong_code");
    return { error: WRONG_CODE, code };
  }

  await grantRsvpAccess();
  await logActivity("guest", "rsvp.unlock");
  redirect("/rsvp");
}

/**
 * Validates an RSVP and stores it in the database.
 * Accepts only answers from a browser that passed the code gate (the /rsvp access cookie): the action
 * can be posted directly, so this is the real lock. Reports "sent" only when the database confirms
 * the row was written. Never logs the answer.
 */
export async function submitRsvp(_prev: RsvpState, form: FormData): Promise<RsvpState> {
  const { rsvp } = await getSiteContent();
  if (isPastDeadline(rsvp.deadline)) return { status: "closed", errors: {}, values: {} };

  const parsed = parseRsvp(form, { fullNames: true });
  const values = parsed.values;

  // Honeypot: real guests never see or fill this field. A bot is told its answer arrived, and nothing is stored.
  const trap = form.get("hp_note");
  if (typeof trap === "string" && trap !== "") {
    return { status: "sent", errors: {}, values: { attending: values.attending } };
  }

  // No code set up: refuse rather than accept everyone. No access cookie (expired, or the code changed): back to the gate.
  if (!rsvpAccessConfigured()) return { status: "unavailable", errors: {}, values };
  if (!(await hasRsvpAccess())) return { status: "locked", errors: {}, values };
  if (!parsed.ok) return { status: "invalid", errors: parsed.errors, values };

  const ip = clientIp(await headers());
  if (sends.blocked(ip)) return { status: "failed", errors: {}, values };
  sends.hit(ip);

  const result = await createAnswer(parsed.answer, "web", submissionKey(form));
  if (!result.ok) {
    return { status: result.error === "not_configured" ? "unavailable" : "failed", errors: {}, values };
  }
  // No answer id: it would tie this anonymous line to a named answer.
  await logActivity("guest", "rsvp.submit", "", parsed.answer.attending ? `áno · ${parsed.answer.guests}` : "nie");
  syncAfterWrite();
  return { status: "sent", errors: {}, values: { attending: values.attending } };
}
