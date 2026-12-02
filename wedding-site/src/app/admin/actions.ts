"use server";

import { after } from "next/server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { adminConfigured, endSession, loginFailures, MIN_PASSWORD, passwordMatches, requireAdmin, revokeSessions, startSession } from "@/lib/auth";
import { dbConfigured } from "@/lib/db";
import { clientIp } from "@/lib/limit";
import { LIMITS, parseRsvp } from "@/lib/rsvp";
import { createAnswer, deleteAnswer, listAnswers, setAnswerInvite, setAnswerStanding, setGuestDiet, setPersonCounted, updateAnswer, type StoreResult } from "@/lib/answers";
import { createInvites, deleteInvite, listInvites, markReminded, setInvitePotential, updateInvite } from "@/lib/invites";
import { check, resetContent, saveContent } from "@/lib/content";
import { syncPending, type SyncResult } from "@/lib/mirror";
import { postgresConfigured } from "@/lib/postgres";
import { fold, INVITE_LIMITS, isSide, parseBulk, parseInvite, potentialPlaces, resolveGuests } from "@/lib/records";
import { listSettled, SETTLED_LIMITS, setSettled } from "@/lib/settled";
import { CONTENT_KEYS, type ContentKey } from "@/lib/site-content";
import { isPayer, isPlace, LODGING_LIMITS, matchRows, personKey } from "@/lib/lodging";
import { listLodging, writeLodging, type LodgingFields, type LodgingWrite } from "@/lib/lodging-store";
import type { AdminFormState, ContentFormState, InviteFormState, LoginState } from "@/lib/admin";

const storeMessage: Record<Extract<StoreResult, { ok: false }>["error"], string> = {
  not_configured: "Databáza nie je pripojená. Skontrolujte SUPABASE_DATABASE_URL (pozri README).",
  not_found: "Tento záznam už neexistuje. Obnovte stránku.",
  conflict: "Medzitým to niekto upravil na inom zariadení. Obnovte stránku a zmeny urobte znova.",
  failed: "Uloženie zlyhalo. Skúste to o chvíľu znova.",
};

const stamp = () => Date.now();
const id = (form: FormData, key = "id") => {
  const v = form.get(key);
  return typeof v === "string" && /^[0-9a-f-]{36}$/.test(v) ? v : "";
};
/** The version the editor opened (`updatedAt`); "" when missing, which matches no row. */
const version = (form: FormData) => {
  const v = form.get("updatedAt");
  return typeof v === "string" ? v.slice(0, 40) : "";
};

/** After every write: refresh the admin pages and copy what changed to the Sheet once the reply is sent. */
function changed(paths: string[] = ["/admin"]) {
  for (const p of paths) revalidatePath(p, "layout");
  if (!postgresConfigured()) after(() => syncPending());
}

export async function login(_prev: LoginState, form: FormData): Promise<LoginState> {
  if (!adminConfigured()) {
    return { error: `Prihlásenie nie je nastavené. Chýba ADMIN_PASSWORD (aspoň ${MIN_PASSWORD} znakov) alebo ADMIN_SESSION_SECRET.` };
  }
  const ip = clientIp(await headers());
  // Counted before the password is checked, so parallel tries can't race past the limit.
  if (loginFailures.perIp.blocked(ip) || !(await withinTries(ip))) {
    return { error: "Príliš veľa pokusov. Skúste to znova o 15 minút." };
  }

  const password = form.get("password");
  if (typeof password !== "string" || !passwordMatches(password)) {
    loginFailures.perIp.hit(ip);
    await new Promise((r) => setTimeout(r, 600));
    return { error: "Nesprávne heslo." };
  }
  loginFailures.perIp.clear(ip);
  await loginFailures.tries.clear(ip).catch(() => {}); // a stale count only expires with its window
  await startSession();
  redirect("/admin");
}

/** The database count of tries. If the database can't answer, the in-memory brakes still hold. */
async function withinTries(ip: string): Promise<boolean> {
  if (!dbConfigured()) return true;
  try {
    return await loginFailures.tries.attempt(ip);
  } catch (err) {
    console.error(`Login limit unavailable: ${err instanceof Error ? err.message : "unknown error"}`);
    return true;
  }
}

export async function logout(): Promise<void> {
  await endSession();
  redirect("/admin/login");
}

/** For a lost phone or a borrowed computer: every other device has to sign in again; this one stays. */
export async function signOutEverywhere(): Promise<AdminFormState> {
  await requireAdmin();
  if (!dbConfigured()) return { status: "error", errors: {}, message: storeMessage.not_configured, at: stamp() };
  if (!(await revokeSessions())) return { status: "error", errors: {}, message: storeMessage.failed, at: stamp() };
  await startSession();
  return { status: "saved", errors: {}, message: "Ostatné zariadenia sú odhlásené.", at: stamp() };
}

// ---- answers ----

export async function saveAnswer(_prev: AdminFormState, form: FormData): Promise<AdminFormState> {
  await requireAdmin();
  const parsed = parseRsvp(form);
  if (!parsed.ok) return { status: "invalid", errors: parsed.errors, at: stamp() };

  const answerId = id(form);
  const invite = id(form, "invite") || null;
  const result = answerId ? await updateAnswer(answerId, parsed.answer, invite, version(form)) : await createAnswer(parsed.answer, "admin", "", invite);
  if (!result.ok) return { status: "error", errors: {}, message: storeMessage[result.error], at: stamp() };
  changed();
  return { status: "saved", errors: {}, at: stamp() };
}

export async function removeAnswer(_prev: AdminFormState, form: FormData): Promise<AdminFormState> {
  await requireAdmin();
  const answerId = id(form);
  if (!answerId) return { status: "error", errors: {}, message: "Chýba ID odpovede.", at: stamp() };
  const result = await deleteAnswer(answerId);
  if (!result.ok) return { status: "error", errors: {}, message: storeMessage[result.error], at: stamp() };
  changed();
  return { status: "saved", errors: {}, at: stamp() };
}

/** Adds, changes or (empty text) removes one guest's diet or allergy note, from the guests page. */
export async function saveGuestDiet(_prev: AdminFormState, form: FormData): Promise<AdminFormState> {
  await requireAdmin();
  const answerId = id(form);
  const slot = Number(form.get("slot"));
  const raw = form.get("diet");
  // „Odstrániť“ sends clear=1 and removes the note whatever the text box holds.
  const diet = form.get("clear") === "1" ? "" : typeof raw === "string" ? raw.trim() : "";
  if (!answerId || !Number.isInteger(slot) || slot < 0) return { status: "error", errors: {}, message: "Chýba hosť. Obnovte stránku.", at: stamp() };
  if (diet.length > LIMITS.diet) return { status: "error", errors: {}, message: `Najviac ${LIMITS.diet} znakov.`, at: stamp() };
  const result = await setGuestDiet(answerId, slot, diet, version(form));
  if (!result.ok) return { status: "error", errors: {}, message: storeMessage[result.error], at: stamp() };
  changed();
  return { status: "saved", errors: {}, at: stamp() };
}

export async function assignInvite(_prev: AdminFormState, form: FormData): Promise<AdminFormState> {
  await requireAdmin();
  const answerId = id(form);
  if (!answerId) return { status: "error", errors: {}, message: "Chýba ID odpovede.", at: stamp() };
  const inviteId = id(form, "invite") || null;
  if (inviteId) {
    // A stale screen may offer an invitation deleted meanwhile.
    const current = await listInvites();
    if (!current.ok) return { status: "error", errors: {}, message: storeMessage[current.error], at: stamp() };
    if (!current.data.some((i) => i.id === inviteId)) return { status: "error", errors: {}, message: storeMessage.not_found, at: stamp() };
  }
  const result = await setAnswerInvite(answerId, inviteId);
  if (!result.ok) return { status: "error", errors: {}, message: storeMessage[result.error], at: stamp() };
  changed();
  return { status: "saved", errors: {}, at: stamp() };
}

/** The answers and invitations as the screens see them, to act on what is there now rather than on a stale screen. */
async function current() {
  const [a, i, settled] = await Promise.all([listAnswers(), listInvites(), listSettled()]);
  if (!a.ok) return a;
  if (!i.ok) return i;
  return { ok: true as const, answers: a.data, guests: resolveGuests(a.data, i.data, settled) };
}

/** „Nepočítať“ (`count=0`) one person in an answer, or count them again (`count=1`). */
export async function countPerson(_prev: AdminFormState, form: FormData): Promise<AdminFormState> {
  await requireAdmin();
  const answerId = id(form);
  const name = form.get("name");
  if (!answerId || typeof name !== "string" || !name) return { status: "error", errors: {}, message: "Chýba meno.", at: stamp() };
  const result = await setPersonCounted(answerId, name.slice(0, 200), form.get("count") === "0");
  if (!result.ok) return { status: "error", errors: {}, message: storeMessage[result.error], at: stamp() };
  changed();
  return { status: "saved", errors: {}, at: stamp() };
}

/**
 * „Vrátiť“: a replaced answer counts again (answers sent after this replace it as usual).
 * With `only=1`, „Ponechať túto“: this answer counts and the others on its invitation are set aside.
 */
export async function keepAnswer(_prev: AdminFormState, form: FormData): Promise<AdminFormState> {
  await requireAdmin();
  const answerId = id(form);
  if (!answerId) return { status: "error", errors: {}, message: "Chýba ID odpovede.", at: stamp() };
  let others: string[] = [];
  if (form.get("only") === "1") {
    const now = await current();
    if (!now.ok) return { status: "error", errors: {}, message: storeMessage[now.error], at: stamp() };
    const inviteId = now.guests.inviteOf[answerId];
    if (!inviteId) return { status: "error", errors: {}, message: storeMessage.not_found, at: stamp() };
    others = now.guests.invites[inviteId].answerIds.filter((x) => x !== answerId);
  }
  const kept = await setAnswerStanding([answerId], "keep");
  const result = kept.ok ? await setAnswerStanding(others, "replaced") : kept;
  if (!result.ok) return { status: "error", errors: {}, message: storeMessage[result.error], at: stamp() };
  changed();
  return { status: "saved", errors: {}, at: stamp() };
}

/**
 * „Označiť ako vyriešené“ (or, with `undo=1`, back on the list). Settled at the review's
 * stamp as the data stands now, so a review that changed meanwhile isn't settled blind.
 */
export async function settleReview(_prev: AdminFormState, form: FormData): Promise<AdminFormState> {
  await requireAdmin();
  const key = form.get("key");
  if (typeof key !== "string" || key.length > SETTLED_LIMITS.key || !/^[a-z]{1,2}-[0-9a-f-]+$/.test(key))
    return { status: "error", errors: {}, message: "Neplatná požiadavka.", at: stamp() };
  let mark: string | null = null;
  if (form.get("undo") !== "1") {
    const now = await current();
    if (!now.ok) return { status: "error", errors: {}, message: storeMessage[now.error], at: stamp() };
    mark = now.guests.stamps[key] ?? null;
    if (mark === null || mark.length > SETTLED_LIMITS.stamp)
      return { status: "error", errors: {}, message: "Medzitým sa to zmenilo. Obnovte stránku.", at: stamp() };
  }
  const result = await setSettled(key, mark);
  if (!result.ok) return { status: "error", errors: {}, message: storeMessage[result.error], at: stamp() };
  changed();
  return { status: "saved", errors: {}, at: stamp() };
}

// ---- invites ----

/**
 * Adds or edits one invitation. A new one made from an answer (`assign`, the answer's id)
 * gets that answer assigned to it in the same step.
 */
export async function saveInvite(_prev: InviteFormState, form: FormData): Promise<InviteFormState> {
  await requireAdmin();
  const parsed = parseInvite(form);
  if (!parsed.ok) return { status: "invalid", errors: parsed.errors, at: stamp() };
  const inviteId = id(form);
  const result = inviteId ? await updateInvite(inviteId, parsed.invite, version(form)) : await createInvites([parsed.invite]);
  if (!result.ok) return { status: "error", errors: {}, message: storeMessage[result.error], at: stamp() };
  const answerId = !inviteId ? id(form, "assign") : "";
  const created = Array.isArray(result.data) ? result.data[0] : undefined;
  if (answerId && created) {
    const linked = await setAnswerInvite(answerId, created);
    if (!linked.ok) {
      changed();
      return { status: "saved", errors: {}, message: "Pozvánka je uložená, ale odpoveď sa k nej nepodarilo priradiť. Priraďte ju v Odpovediach.", at: stamp() };
    }
  }
  changed();
  return { status: "saved", errors: {}, at: stamp() };
}

/**
 * Puts people from an answer on its invitation („Prijať“): their names join the invitation's,
 * and with `grow` (they were beyond its places) the number of places rises by as many.
 * With `confirm` they were in potential places without a name: those places become sure.
 */
export async function addToInvite(_prev: InviteFormState, form: FormData): Promise<InviteFormState> {
  await requireAdmin();
  const inviteId = id(form, "invite");
  if (!inviteId) return { status: "error", errors: {}, message: "Chýba ID pozvánky.", at: stamp() };
  const names = form
    .getAll("name")
    .map((n) => (typeof n === "string" ? n.normalize("NFC").replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim().slice(0, INVITE_LIMITS.household) : ""))
    .filter((n) => n.length >= 2)
    .slice(0, INVITE_LIMITS.members);
  if (!names.length) return { status: "error", errors: {}, message: "Chýba meno.", at: stamp() };
  const current = await listInvites();
  if (!current.ok) return { status: "error", errors: {}, message: storeMessage[current.error], at: stamp() };
  const inv = current.data.find((i) => i.id === inviteId);
  if (!inv) return { status: "error", errors: {}, message: storeMessage.not_found, at: stamp() };
  const added = names.filter((n, i) => !inv.members.some((m) => fold(m) === fold(n)) && names.findIndex((x) => fold(x) === fold(n)) === i);
  const members = [...inv.members, ...added];
  if (members.length > INVITE_LIMITS.members) return { status: "error", errors: {}, message: `Na pozvánke môže byť najviac ${INVITE_LIMITS.members} mien.`, at: stamp() };
  const grow = form.get("grow") === "1" ? added.length : 0;
  const expected = Math.min(INVITE_LIMITS.expectedMax, Math.max(inv.expected + grow, members.length));
  const { household, side, group, contact, note, potential, potentialMembers } = inv;
  // `confirm`: they were in potential places without a name, which now become theirs, sure ones.
  // Otherwise a name takes a potential place only once no sure one is left.
  const confirm = form.get("confirm") === "1" ? added.length : 0;
  const potentialSlots = Math.min(Math.max(0, inv.potentialSlots - confirm), expected - members.length);
  const result = await updateInvite(
    inv.id,
    { household, members, expected, side, group, contact, note, potential, potentialMembers, potentialSlots },
    inv.updatedAt,
  );
  if (!result.ok) return { status: "error", errors: {}, message: storeMessage[result.error], at: stamp() };
  changed();
  return { status: "saved", errors: {}, at: stamp() };
}

export async function addInvitesInBulk(_prev: InviteFormState, form: FormData): Promise<InviteFormState> {
  await requireAdmin();
  const text = form.get("lines");
  const side = form.get("side");
  const group = form.get("group");
  if (!isSide(side)) return { status: "invalid", errors: { side: "Vyberte stranu." }, at: stamp() };
  const current = await listInvites();
  if (!current.ok) return { status: "error", errors: {}, message: storeMessage[current.error], at: stamp() };
  const { items, skipped } = parseBulk(
    typeof text === "string" ? text : "",
    side,
    typeof group === "string" ? group.trim() : "",
    current.data.map((i) => i.household),
    form.get("potential") === "1",
  );
  const already = skipped.length ? ` Už v zozname, preskočené: ${skipped.slice(0, 5).join(", ")}${skipped.length > 5 ? ` a ďalšie (${skipped.length - 5})` : ""}.` : "";
  if (items.length === 0)
    return { status: "invalid", errors: { household: skipped.length ? `Nič nové.${already}` : "Napíšte aspoň jednu domácnosť na riadok." }, at: stamp() };
  const result = await createInvites(items, true);
  if (!result.ok) return { status: "error", errors: {}, message: storeMessage[result.error], at: stamp() };
  changed();
  return { status: "saved", errors: {}, message: `Pridané: ${result.data.length}.${already}`, at: stamp() };
}

export async function removeInvite(_prev: InviteFormState, form: FormData): Promise<InviteFormState> {
  await requireAdmin();
  const inviteId = id(form);
  if (!inviteId) return { status: "error", errors: {}, message: "Chýba ID pozvánky.", at: stamp() };
  const result = await deleteInvite(inviteId);
  if (!result.ok) return { status: "error", errors: {}, message: storeMessage[result.error], at: stamp() };
  changed();
  return { status: "saved", errors: {}, at: stamp() };
}

export async function toggleReminded(_prev: InviteFormState, form: FormData): Promise<InviteFormState> {
  await requireAdmin();
  const inviteId = id(form);
  if (!inviteId) return { status: "error", errors: {}, message: "Chýba ID pozvánky.", at: stamp() };
  const result = await markReminded(inviteId, form.get("reminded") === "yes");
  if (!result.ok) return { status: "error", errors: {}, message: storeMessage[result.error], at: stamp() };
  changed();
  return { status: "saved", errors: {}, at: stamp() };
}

/** Moves an invitation to the potential ones (`potential=1`) or back to the active ones. */
export async function moveInvite(_prev: InviteFormState, form: FormData): Promise<InviteFormState> {
  await requireAdmin();
  const inviteId = id(form);
  if (!inviteId) return { status: "error", errors: {}, message: "Chýba ID pozvánky.", at: stamp() };
  const potential = form.get("potential") === "1";
  let result: StoreResult<boolean> = await setInvitePotential(inviteId, potential, version(form));
  if (result.ok && !potential) {
    // Moved to the active ones with nobody sure on it: everyone on it is now invited.
    const current = await listInvites();
    const inv = current.ok ? current.data.find((i) => i.id === inviteId) : undefined;
    if (inv && potentialPlaces(inv) >= inv.expected) result = await updateInvite(inv.id, { ...inv, potentialMembers: [], potentialSlots: 0 }, inv.updatedAt);
  }
  if (!result.ok) return { status: "error", errors: {}, message: storeMessage[result.error], at: stamp() };
  changed();
  return { status: "saved", errors: {}, at: stamp() };
}

// ---- accommodation ----

/** One line of typed text: control characters out, spaces folded, cut to `max`. */
const line = (v: FormDataEntryValue | null, max: number) =>
  typeof v === "string" ? v.normalize("NFC").replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "";

/** A person from the guest list (`p:<answer>:<slot>`) or a stored decision (its id). */
const lodgingTarget = (v: FormDataEntryValue) =>
  typeof v === "string" && (/^p:[0-9a-f-]{36}:\d{1,2}$/.test(v) || /^[0-9a-f-]{36}$/.test(v)) ? v : "";

/**
 * Changes the accommodation of one person or a whole household (`t`, repeated): `op=add` puts
 * them on the list, `op=remove` takes them off, `op=set` changes only the fields sent (place,
 * placeNote, payer). People are looked up again here, so a stale screen can't name someone else.
 */
export async function saveLodging(_prev: AdminFormState, form: FormData): Promise<AdminFormState> {
  await requireAdmin();
  const fail = (message: string): AdminFormState => ({ status: "error", errors: {}, message, at: stamp() });
  const op = form.get("op");
  if (op !== "set" && op !== "add" && op !== "remove") return fail("Neplatná požiadavka.");
  const targets = [...new Set(form.getAll("t").map(lodgingTarget).filter(Boolean))];
  if (!targets.length) return fail("Chýba hosť. Obnovte stránku.");
  if (targets.length > LODGING_LIMITS.targets) return fail(`Naraz najviac ${LODGING_LIMITS.targets} ľudí.`);

  const fields: LodgingFields = {};
  if (form.has("place")) {
    const place = form.get("place");
    if (place !== "" && !isPlace(place)) return fail("Neznáme miesto.");
    fields.place = place;
    if (place !== "other") fields.placeNote = "";
  }
  if (form.has("placeNote")) fields.placeNote = line(form.get("placeNote"), LODGING_LIMITS.note);
  if (form.has("payer")) {
    const payer = form.get("payer");
    if (payer !== "" && !isPayer(payer)) return fail("Neznáme platenie.");
    fields.payer = payer;
  }
  if (op === "add") fields.listed = true;
  if (op === "remove") fields.listed = false;

  const [a, i, l] = await Promise.all([listAnswers(), listInvites(), listLodging()]);
  if (!a.ok) return fail(storeMessage[a.error]);
  if (!i.ok) return fail(storeMessage[i.error]);
  if (!l.ok) return fail(storeMessage[l.error]);
  const people = resolveGuests(a.data, i.data).people;
  const matched = matchRows(people, l.data);
  const person = new Map(people.map((p) => [personKey(p), p]));
  const row = new Map(l.data.map((r) => [r.id, r]));
  const current = new Set([...matched.values()].map((r) => r.id));

  const writes: LodgingWrite[] = [];
  for (const t of targets) {
    if (t.startsWith("p:")) {
      const p = person.get(t);
      if (!p) continue;
      const known = matched.get(t);
      writes.push(
        known
          ? { kind: "update", id: known.id, fields }
          : { kind: "insert", answerId: p.answerId, inviteId: p.inviteId, name: p.name, household: "", fields },
      );
    } else {
      const r = row.get(t);
      if (!r) continue;
      // Removing someone typed in by name, or a decision about someone no longer coming, deletes
      // the row: a kept „removed“ row would hide that guest if they later answer again.
      const gone = op === "remove" && (!r.answerId || !current.has(r.id));
      writes.push(gone ? { kind: "delete", id: r.id } : { kind: "update", id: r.id, fields });
    }
  }
  if (!writes.length) return fail(storeMessage.not_found);
  const result = await writeLodging(writes);
  if (!result.ok) return fail(storeMessage[result.error]);
  changed();
  return { status: "saved", errors: {}, at: stamp() };
}

/** Adds someone who isn't on the guest list (a band member, a relative who only sleeps over) by name. */
export async function addLodgingGuest(_prev: AdminFormState, form: FormData): Promise<AdminFormState> {
  await requireAdmin();
  const name = line(form.get("name"), LODGING_LIMITS.name);
  if (name.length < 2) return { status: "invalid", errors: { name: "Napíšte meno." }, at: stamp() };
  const place = form.get("place") ?? "";
  const payer = form.get("payer") ?? "";
  if ((place !== "" && !isPlace(place)) || (payer !== "" && !isPayer(payer))) return { status: "error", errors: {}, message: "Neplatná požiadavka.", at: stamp() };
  const result = await writeLodging([
    {
      kind: "insert",
      answerId: null,
      inviteId: null,
      name,
      household: line(form.get("household"), LODGING_LIMITS.household),
      fields: { listed: true, place, placeNote: place === "other" ? line(form.get("placeNote"), LODGING_LIMITS.note) : "", payer },
    },
  ]);
  if (!result.ok) return { status: "error", errors: {}, message: storeMessage[result.error], at: stamp() };
  changed();
  return { status: "saved", errors: {}, at: stamp() };
}

// ---- Sheet ----

export async function syncSheet(): Promise<SyncResult> {
  await requireAdmin();
  const result = await syncPending();
  revalidatePath("/admin", "layout");
  return result;
}

// ---- site content ----

const isKey = (v: unknown): v is ContentKey => CONTENT_KEYS.includes(v as ContentKey);

/**
 * The guest pages are static: rebuild them (and the calendar file) on the next visit. The
 * layout covers them all; the calendar file, a route handler, and /rsvp, with its own
 * revalidate, are named as well in case the layout doesn't reach them on Vercel.
 */
function refreshGuestPages() {
  revalidatePath("/", "layout");
  revalidatePath("/svadba.ics");
  revalidatePath("/rsvp");
}

/** Saves one part of the site (programme, requests, FAQ, details) and rebuilds the guest pages. */
export async function saveSiteContent(_prev: ContentFormState, form: FormData): Promise<ContentFormState> {
  await requireAdmin();
  const key = form.get("key");
  const raw = form.get("value");
  if (!isKey(key) || typeof raw !== "string" || raw.length > 100_000) {
    return { status: "error", errors: {}, message: "Neplatná požiadavka.", at: stamp() };
  }
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return { status: "error", errors: {}, message: "Neplatné údaje.", at: stamp() };
  }
  const checked = check(key, value);
  if (!checked.ok) return { status: "invalid", errors: checked.errors, message: "Opravte zvýraznené polia.", at: stamp() };
  const saved = await saveContent(key, checked.value, version(form) || null);
  if (saved !== "saved") return { status: "error", errors: {}, message: storeMessage[saved], at: stamp() };
  refreshGuestPages();
  return { status: "saved", errors: {}, at: stamp() };
}

export async function resetSiteContent(_prev: ContentFormState, form: FormData): Promise<ContentFormState> {
  await requireAdmin();
  const key = form.get("key");
  if (!isKey(key)) return { status: "error", errors: {}, message: "Neplatná požiadavka.", at: stamp() };
  if (!(await resetContent(key))) return { status: "error", errors: {}, message: storeMessage.failed, at: stamp() };
  refreshGuestPages();
  return { status: "saved", errors: {}, message: "reset", at: stamp() };
}
