"use server";

import { after } from "next/server";
import { headers } from "next/headers";
import { createAnswer } from "@/lib/answers";
import { getSiteContent } from "@/lib/content";
import { clientIp, createLimiter } from "@/lib/limit";
import { isPastDeadline, parseRsvp, submissionKey, type RsvpState } from "@/lib/rsvp";
import { checkCode, type CodeCheck } from "@/lib/rsvp-code";
import { syncPending } from "@/lib/mirror";
import { postgresConfigured } from "@/lib/postgres";

// A household sends one answer, maybe a retry or two; ten in ten minutes from one address is a script.
const sends = createLimiter(10, 10 * 60 * 1000);
const WRONG_CODE = "Tento kód nepoznáme. Skontrolujte ho, prosím, na pozvánke.";
const TOO_MANY = "Priveľa pokusov. Skúste to, prosím, znova o 15 minút.";

/**
 * Validates an RSVP and stores it in the database.
 * Accepts only answers carrying the invitation code (RSVP_CODE). Reports "sent" only when the
 * database confirms the row was written. Never logs the answer or the code.
 */
export async function submitRsvp(_prev: RsvpState, form: FormData): Promise<RsvpState> {
  const { rsvp } = await getSiteContent();
  if (isPastDeadline(rsvp.deadline)) return { status: "closed", errors: {}, values: {} };

  const parsed = parseRsvp(form);
  const typed = form.get("code");
  const values = { ...parsed.values, code: typeof typed === "string" ? typed.trim().slice(0, 64) : "" };

  // Honeypot: real guests never see or fill this field. A bot is told its answer arrived, and nothing is stored.
  const trap = form.get("hp_note");
  if (typeof trap === "string" && trap !== "") {
    return { status: "sent", errors: {}, values: { attending: values.attending } };
  }

  const ip = clientIp(await headers());
  let check: CodeCheck;
  try {
    check = await checkCode(typed, ip);
  } catch {
    return { status: "failed", errors: {}, values };
  }
  // No code or no database set up: refuse rather than accept everyone.
  if (check === "unavailable") return { status: "unavailable", errors: {}, values };
  const fieldErrors = parsed.ok ? {} : parsed.errors;
  if (check !== "ok") {
    return { status: "invalid", errors: { ...fieldErrors, code: check === "blocked" ? TOO_MANY : WRONG_CODE }, values };
  }
  if (!parsed.ok) return { status: "invalid", errors: fieldErrors, values };

  if (sends.blocked(ip)) return { status: "invalid", errors: { code: TOO_MANY }, values };
  sends.hit(ip);

  const result = await createAnswer(parsed.answer, "web", submissionKey(form));
  if (!result.ok) {
    return { status: result.error === "not_configured" ? "unavailable" : "failed", errors: {}, values };
  }
  if (!postgresConfigured()) after(() => syncPending());
  return { status: "sent", errors: {}, values: { attending: values.attending } };
}
