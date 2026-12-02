// Shared RSVP types and validation. Runs on the server (authoritative) and is
// safe to import on the client (no secrets here).
import { isFullName } from "./match";

/** `diet`: one guest's diet or allergy note. */
export const LIMITS = { name: 100, diet: 200, message: 1000, guestsMax: 10 } as const;

/**
 * `party-2` … `party-10`: the name of the second, third … guest. `kid-2` … `kid-10`: "kid" or "adult" for the same guest;
 * `kid-1`, the respondent, only from /admin (a household where only the children come).
 * `diet-1` … `diet-10`: what that guest doesn't eat, the respondent being `diet-1`.
 */
export type Field =
  | "name"
  | "attending"
  | "guests"
  | "stay"
  | "message"
  | `party-${number}`
  | `kid-${number}`
  | `diet-${number}`;

export type RsvpStatus =
  | "idle"
  | "invalid" // fix the highlighted fields
  | "sent" // the endpoint confirmed delivery
  | "unavailable" // no destination configured yet: nothing was sent
  | "failed" // the endpoint refused or timed out: nothing confirmed
  | "closed" // past the deadline
  | "locked"; // this browser hasn't passed the code gate (or the code changed): nothing was sent

export interface RsvpState {
  status: RsvpStatus;
  errors: Partial<Record<Field, string>>;
  /** Echo of what the guest typed, so a failed attempt keeps their answers. */
  values: Partial<Record<Field, string>>;
}

export interface RsvpAnswer {
  name: string;
  attending: boolean;
  guests: number;
  /** Everyone coming, the respondent first; as many names as guests. Empty when not coming. */
  party: string[];
  /** One flag per name in `party` (same order): true for a child. The respondent is one only when /admin says so. */
  kids: boolean[];
  /** One diet or allergy note per name in `party` (same order), "" for none. */
  diets: string[];
  /** The household's diets in one text (`dietSummary`); older answers have only this. */
  dietary: string;
  /** Non-binding interest in the guesthouse held for guests: "yes", "no", or "" when not answered. */
  stay: StayInterest;
  message: string;
}

export type StayInterest = "yes" | "no" | "";

export const initialRsvpState: RsvpState = { status: "idle", errors: {}, values: {} };

// Strip control characters except newlines and tabs, normalise, trim.
function clean(value: FormDataEntryValue | null, max: number, multiline = false): string {
  if (typeof value !== "string") return "";
  const stripped = value.normalize("NFC").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "");
  const flat = multiline ? stripped.replace(/\r\n?/g, "\n") : stripped.replace(/\s+/g, " ");
  return flat.trim().slice(0, max + 1);
}

/**
 * `fullNames` (the guest form): the respondent and every adult guest need a first
 * name and a surname, so answers from one household can be told apart and merged
 * (records.ts `resolveGuests`); a child may be a first name alone. /admin leaves it
 * off, so older answers and notes taken by phone stay editable.
 */
export function parseRsvp(form: FormData, { fullNames = false } = {}):
  | { ok: true; answer: RsvpAnswer; values: RsvpState["values"] }
  | { ok: false; errors: RsvpState["errors"]; values: RsvpState["values"] } {
  const name = clean(form.get("name"), LIMITS.name);
  const attendingRaw = clean(form.get("attending"), 3);
  const guestsRaw = clean(form.get("guests"), 2);
  const message = clean(form.get("message"), LIMITS.message, true);
  const stayRaw = clean(form.get("stay"), 3);
  // One `party` input per guest after the respondent (inputs party-2 … party-N, in order).
  const others = form.getAll("party").map((v) => clean(v, LIMITS.name));
  const values: RsvpState["values"] = { name, attending: attendingRaw, guests: guestsRaw, stay: stayRaw, message };
  others.forEach((o, i) => (values[`party-${i + 2}`] = o));
  // `kid-N` radios pair with `party-N`; anything but "kid" counts as an adult.
  const kidFlags = others.map((_, i) => clean(form.get(`kid-${i + 2}`), 5) === "kid");
  kidFlags.forEach((k, i) => (values[`kid-${i + 2}`] = k ? "kid" : "adult"));
  // The guest form always answers for an adult; /admin may log a child answering for a household.
  const respondentKid = !fullNames && clean(form.get("kid-1"), 5) === "kid";
  if (respondentKid) values["kid-1"] = "kid";
  // `diet-N` pairs with the N-th person, the respondent being 1.
  const allDiets = Array.from({ length: LIMITS.guestsMax }, (_, i) => clean(form.get(`diet-${i + 1}`), LIMITS.diet));
  allDiets.forEach((d, i) => d && (values[`diet-${i + 1}`] = d));
  const errors: RsvpState["errors"] = {};

  const FULL = "Napíšte, prosím, meno aj priezvisko.";
  if (name.length < 2) errors.name = "Napíšte, prosím, svoje meno.";
  else if (name.length > LIMITS.name) errors.name = `Meno môže mať najviac ${LIMITS.name} znakov.`;
  else if (fullNames && !isFullName(name)) errors.name = FULL;

  if (attendingRaw !== "yes" && attendingRaw !== "no") errors.attending = "Vyberte, prosím, či prídete.";
  const attending = attendingRaw === "yes";

  let guests = 0;
  if (attending) {
    guests = Number.parseInt(guestsRaw, 10);
    if (!Number.isInteger(guests) || guests < 1 || guests > LIMITS.guestsMax)
      errors.guests = `Zadajte počet od 1 do ${LIMITS.guestsMax}.`;
    else
      for (let n = 2; n <= guests; n++) {
        const o = others[n - 2] ?? "";
        if (o.length < 2) errors[`party-${n}`] = "Napíšte, prosím, meno a priezvisko.";
        else if (o.length > LIMITS.name) errors[`party-${n}`] = `Meno môže mať najviac ${LIMITS.name} znakov.`;
        else if (fullNames && !kidFlags[n - 2] && !isFullName(o)) errors[`party-${n}`] = `${FULL} Pri dieťati stačí krstné meno.`;
      }
  }
  // Only the people coming: notes left in hidden places are dropped, not refused.
  allDiets.slice(0, errors.guests ? 0 : guests).forEach((d, i) => {
    if (d.length > LIMITS.diet) errors[`diet-${i + 1}`] = `Najviac ${LIMITS.diet} znakov.`;
  });
  if (message.length > LIMITS.message) errors.message = `Najviac ${LIMITS.message} znakov.`;

  if (Object.keys(errors).length > 0) return { ok: false, errors, values };
  const party = attending ? [name, ...others.slice(0, guests - 1)] : [];
  const kids = attending ? [respondentKid, ...kidFlags.slice(0, guests - 1)] : [];
  const diets = allDiets.slice(0, party.length);
  // Optional: anything but a clear yes or no counts as not answered.
  const stay: StayInterest = attending && (stayRaw === "yes" || stayRaw === "no") ? stayRaw : "";
  return { ok: true, answer: { name, attending, guests, party, kids, diets, dietary: dietSummary(party, diets), stay, message }, values };
}

/**
 * The household's diets as one text for the kitchen list, exports and the Sheet:
 * the note alone for one person, else one „Meno: poznámka“ line per person who has one.
 */
export function dietSummary(party: string[], diets: string[]): string {
  if (party.length === 1) return diets[0] ?? "";
  return party
    .map((name, i) => (diets[i] ? `${name}: ${diets[i]}` : ""))
    .filter(Boolean)
    .join("\n");
}

/**
 * The answer with one guest's diet set (`index` in `party`), as the couple corrects it in /admin.
 * An older answer that has only the household text keeps that text for everyone else, which is
 * what the guest list showed them until now.
 */
export function withGuestDiet<A extends RsvpAnswer>(answer: A, index: number, diet: string): A {
  const perPerson = answer.diets.some(Boolean) || answer.dietary === "";
  const diets = answer.party.map((_, i) => (perPerson ? (answer.diets[i] ?? "") : answer.dietary));
  diets[index] = clean(diet, LIMITS.diet).slice(0, LIMITS.diet);
  return { ...answer, diets, dietary: dietSummary(answer.party, diets) };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The answer's key from the form (a UUID the browser makes once per answer), or "" when missing or malformed. */
export function submissionKey(form: FormData): string {
  const value = form.get("submission");
  return typeof value === "string" && UUID.test(value) ? value.toLowerCase() : "";
}

/** True once the deadline day (Slovak time) has passed. */
export function isPastDeadline(deadline: string | null, now = new Date()): boolean {
  if (!deadline) return false;
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Bratislava" }).format(now);
  return today > deadline;
}
