// Guest records as /admin sees them, and the arithmetic over them: who is
// coming, which invitation an answer belongs to, who still owes a reply.
// Pure and safe for the client (no secrets, no database).
import { readDiet } from "./diet";
import { compareHousehold, comparePerson, fold, isStrong, memberMatch, nameKey, personKey, samePerson, suggestInvites, words, type Suggestion } from "./match";
import type { RsvpAnswer, StayInterest } from "./rsvp";

/**
 * How an answer stands against newer ones (see `Guests.superseded`): "" as usual,
 * a newer answer from the same person replaces it; "keep", restored by hand
 * („Vrátiť“): answers that came before it was restored (`keptAt`) no longer
 * replace it; "replaced", set aside by hand („Ponechať túto“ on another answer).
 */
export type Standing = "" | "keep" | "replaced";

export interface StoredAnswer extends RsvpAnswer {
  id: string;
  submittedAt: string;
  updatedAt: string;
  /** "web" from the RSVP form, "admin" when added by hand. */
  source: "web" | "admin";
  /** The invitation this answer was assigned to by hand; `null` lets the name decide. */
  inviteId: string | null;
  /** Waiting to be copied to the Google Sheet. */
  sheetPending: boolean;
  /** Names in `party` the couple chose not to count („Nepočítať“), as typed. Set in /admin only. */
  excluded: string[];
  standing: Standing;
  /** When it was restored (`standing` "keep"); edits don't move it. */
  keptAt: string | null;
}

export type Side = "bride" | "groom" | "both";
export const SIDES: Record<Side, string> = { bride: "Nevesta", groom: "Ženích", both: "Spoloční" };
export const isSide = (v: unknown): v is Side => v === "bride" || v === "groom" || v === "both";

/** One invitation: a household and how many people it is for. */
export interface Invite {
  id: string;
  createdAt: string;
  updatedAt: string;
  household: string;
  /** The names on the invitation, one per person; may be empty. */
  members: string[];
  expected: number;
  side: Side;
  /** Free label, e.g. „Rodina“, „Práca“, „Susedia“. */
  group: string;
  /** Phone or e-mail for the reminder. */
  contact: string;
  note: string;
  remindedAt: string | null;
  sheetPending: boolean;
  /** Not sure yet whether to invite them: the whole invitation stays out of every count until moved to the active ones. */
  potential: boolean;
  /** Names on the invitation (from `members`) not sure to come along, e.g. a partner the couple may not bring. */
  potentialMembers: string[];
  /** Places without a name that are not sure yet; at most `expected - members.length`. */
  potentialSlots: number;
}

/** What the invite form edits. */
export type InviteInput = Pick<
  Invite,
  "household" | "members" | "expected" | "side" | "group" | "contact" | "note" | "potential" | "potentialMembers" | "potentialSlots"
>;

/** Places on an invitation that are only potential (all of them on a potential invitation). */
export const potentialPlaces = (i: Pick<Invite, "potential" | "potentialMembers" | "potentialSlots" | "expected">) =>
  i.potential ? i.expected : Math.min(i.expected, i.potentialMembers.length + i.potentialSlots);

/**
 * Places counted as invited: the sure ones, plus potential names that replied
 * yes (`realized`, see `InviteState`). None on a potential invitation.
 */
export const invitedPlaces = (i: Invite, realized = 0) =>
  i.potential ? 0 : i.expected - potentialPlaces(i) + Math.min(realized, i.potentialMembers.length);

/** The groups the invite form offers. Older invites may hold other values; the form keeps those. */
export const INVITE_GROUPS = ["Rodina", "Práca", "Kamaráti", "Známi"] as const;

export const INVITE_LIMITS = { household: 100, members: 20, expectedMax: 20, group: 60, contact: 200, note: 500 } as const;

const line = (v: FormDataEntryValue | null, max: number) =>
  typeof v === "string" ? v.normalize("NFC").replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "";

/** Validates the invite form. Members come one per field, each named `member`; empty ones are dropped. */
export function parseInvite(form: FormData):
  | { ok: true; invite: InviteInput }
  | { ok: false; errors: Partial<Record<keyof InviteInput, string>> } {
  // Potential names and places come as `potentialMember` (a name from the rows) and `potentialSlots`; `potential=1` marks the whole invitation.
  const household = line(form.get("household"), INVITE_LIMITS.household + 1);
  const members = form
    .getAll("member")
    .map((m) => line(m, INVITE_LIMITS.household))
    .filter((m, i, all) => m.length > 0 && all.findIndex((x) => fold(x) === fold(m)) === i);
  const expectedRaw = line(form.get("expected"), 3);
  const expected = expectedRaw === "" ? Math.max(1, members.length) : Number.parseInt(expectedRaw, 10);
  const side = form.get("side");
  const errors: Partial<Record<keyof InviteInput, string>> = {};
  if (household.length < 2) errors.household = "Napíšte meno domácnosti, napríklad „Novákovci“.";
  else if (household.length > INVITE_LIMITS.household) errors.household = `Najviac ${INVITE_LIMITS.household} znakov.`;
  if (members.length > INVITE_LIMITS.members) errors.members = `Najviac ${INVITE_LIMITS.members} mien.`;
  if (!Number.isInteger(expected) || expected < 1 || expected > INVITE_LIMITS.expectedMax)
    errors.expected = `Zadajte počet od 1 do ${INVITE_LIMITS.expectedMax}.`;
  else if (expected < members.length)
    errors.expected = `Na pozvánke je ${members.length} mien. Zvýšte počet, alebo mená skráťte.`;
  if (!isSide(side)) errors.side = "Vyberte stranu.";
  const potential = form.get("potential") === "1";
  // Matched by name, not by row: empty and repeated rows are dropped above.
  const marked = new Set(form.getAll("potentialMember").map((m) => fold(line(m, INVITE_LIMITS.household))));
  const potentialMembers = members.filter((m) => marked.has(fold(m)));
  const slotsRaw = line(form.get("potentialSlots"), 3);
  const potentialSlots = slotsRaw === "" ? 0 : Number.parseInt(slotsRaw, 10);
  if (!errors.expected) {
    const free = expected - members.length;
    if (!Number.isInteger(potentialSlots) || potentialSlots < 0 || potentialSlots > free)
      errors.potentialSlots = free > 0 ? `Potenciálnych miest bez mena môže byť najviac ${free}.` : "Na pozvánke nie sú miesta bez mena.";
    else if (!potential && potentialMembers.length + potentialSlots >= expected)
      errors.potentialSlots = "Aspoň jeden človek musí byť istý. Ak nie je nikto, presuňte pozvánku medzi zatiaľ nepozvaných.";
  }
  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    invite: {
      household,
      members,
      expected,
      side: side as Side,
      group: line(form.get("group"), INVITE_LIMITS.group),
      contact: line(form.get("contact"), INVITE_LIMITS.contact),
      note: line(form.get("note"), INVITE_LIMITS.note),
      potential,
      potentialMembers,
      potentialSlots,
    },
  };
}

/**
 * Bulk entry: one household per line, „Novákovci; 4“ (also „Novákovci - 4“,
 * „Novákovci (4)“, a tab from a spreadsheet) or „Ján Novák, Eva Nováková“.
 * With a number, the text before it is the household; without, the names are
 * the members and the household is the first name. A household already in
 * `existing`, or twice in the text, is skipped.
 */
export function parseBulk(text: string, side: Side, group: string, existing: string[] = [], potential = false): { items: InviteInput[]; skipped: string[] } {
  const known = new Set(existing.map(nameKey));
  const skipped: string[] = [];
  const items = text
    .split(/\r?\n/)
    .map((l) => l.normalize("NFC").replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, " ").trim())
    .filter((l) => l.length >= 2)
    .slice(0, 300)
    .map((l) => {
      const m = l.match(/^(.*?)(?:\s*[;\t|]\s*|\s+[-–]\s+|\s*\(\s*)(\d{1,2})\s*\)?\s*$/);
      const head = (m ? m[1] : l).replace(/\t/g, " ").trim();
      const members = m ? [] : head.split(/,|;|\t/).map((s) => s.replace(/\s+/g, " ").trim()).filter(Boolean);
      const expected = m ? Number(m[2]) : Math.max(1, members.length);
      return {
        household: (m ? head : members[0] ?? head).replace(/\s+/g, " ").slice(0, INVITE_LIMITS.household),
        members: members.slice(0, INVITE_LIMITS.members).map((s) => s.slice(0, INVITE_LIMITS.household)),
        expected: Math.min(INVITE_LIMITS.expectedMax, Math.max(1, expected, members.length)),
        side,
        group: group.slice(0, INVITE_LIMITS.group),
        contact: "",
        note: "",
        potential,
        potentialMembers: [],
        potentialSlots: 0,
      };
    })
    .filter((i) => {
      if (i.household.length < 2) return false;
      const k = nameKey(i.household);
      if (known.has(k)) {
        skipped.push(i.household);
        return false;
      }
      known.add(k);
      return true;
    });
  return { items, skipped };
}

export { fold } from "./match";

export type InviteStatus = "coming" | "declined" | "waiting";
export type LinkHow = "manual" | "name";

/**
 * Where a person coming stands against their invitation: `listed` is one of its
 * names (or a known form of it), `slot` fills a place the invitation has without
 * a name („Novákovci; 4“, a plus-one), `extra` is beyond what it is for, or
 * someone it doesn't name while its places are taken. `maybe` fills a potential
 * place without a name: they wait for the couple to confirm. `null`: no invitation.
 */
export type Fit = "listed" | "slot" | "maybe" | "extra" | null;

/** One person coming, after duplicates are dropped. */
export interface Person {
  name: string;
  kid: boolean;
  /** The respondent who answered for this person. */
  household: string;
  answerId: string;
  /** This person's place in the answer's party (0 = the respondent), to edit their diet. */
  slot: number;
  inviteId: string | null;
  /** This person's diet note; for answers from before per-person notes, the household's text. */
  dietary: string;
  side: Side | null;
  group: string;
  fit: Fit;
  /** Another invitation that names this person (they may be counted there too). */
  alsoOn?: string;
  /**
   * Not counted until the couple confirms: `invite`, their invitation is potential
   * (moving it to the active ones confirms); `place`, they fill a potential place without a name.
   */
  pending?: "invite" | "place";
  /**
   * Named in the answer but not counted: `excluded`, the couple chose so („Nepočítať“);
   * `elsewhere`, they are counted on their own invitation (`alsoOn`).
   */
  dropped?: "excluded" | "elsewhere";
}

/** Something the couple should look at: the numbers can't settle it alone. */
export type Review =
  /** No invitation matched the names; `suggestions` are the likely ones. */
  | { kind: "unlinked"; answerId: string }
  /** The same name is on more than one invitation. */
  | { kind: "ambiguous"; answerId: string }
  /** The answer names people from several invitations, and the respondent's own isn't clear. */
  | { kind: "spans"; answerId: string }
  /** Answers from different people name the same people; they count from the newer one. */
  | { kind: "duplicate"; inviteId: string | null; answerIds: string[]; people: string[] }
  /** Someone counted as coming on this invitation has said no in an answer of their own. */
  | { kind: "conflict"; inviteId: string; answerIds: string[] }
  /** More people coming than the invitation is for, all of them named on it. */
  | { kind: "over"; inviteId: string; coming: number; expected: number }
  /**
   * People coming on this invitation that it doesn't name and has no free place for,
   * or that another invitation names (`alsoOn`).
   */
  | { kind: "extra"; inviteId: string; coming: number; expected: number; people: { name: string; answerId: string; alsoOn?: string }[] }
  /** A reply came to a potential invitation; its people count once it is moved to the active ones. */
  | { kind: "potentialInvite"; inviteId: string; answerIds: string[]; people: string[] }
  /** People in potential places without a name; they count once confirmed (their name joins the invitation). */
  | { kind: "potentialPlace"; inviteId: string; people: { name: string; answerId: string }[] };

export interface InviteState {
  /** From its answers that still count (not replaced, see `Guests.superseded`). */
  status: InviteStatus;
  /** People counted as coming on this invitation. */
  coming: number;
  /** Potential names on it that replied yes: they count as invited. */
  realized: number;
  /** People coming on it still waiting for confirmation (see `Person.pending`). */
  pending: number;
  /** Every answer linked to it, replaced ones too. */
  answerIds: string[];
}

/**
 * Who is coming, worked out once. Plain objects only, so it can be passed to
 * client components as it is. Every number on /admin and every export reads it.
 */
export interface Guests {
  /** Answer id → invitation id (by hand, or an exact name on exactly one invitation). */
  inviteOf: Record<string, string>;
  how: Record<string, LinkHow>;
  /** Likely invitations for answers without one, best first. */
  suggestions: Record<string, Suggestion[]>;
  invites: Record<string, InviteState>;
  /**
   * Answer id → the newer answer that replaces it: the same person answered the same
   * invitation again, so only the newer counts, „nie“ included. "" when set aside by
   * hand (`Standing`). A replaced answer counts nobody and raises nothing.
   */
  superseded: Record<string, string>;
  /**
   * Everyone coming, each person once: the same person in two answers of one
   * invitation (by `samePerson`, so „Filip“ and „Filip Novák“ too) counts from the
   * newer answer. Names repeated within one answer always count.
   */
  people: Person[];
  /** People coming who wait for the couple's confirmation (`Person.pending`); in no count. */
  pending: Person[];
  /** People named in answers that are not counted (`Person.dropped`). */
  dropped: Person[];
  /** Answer id → how many people are counted from it. */
  counted: Record<string, number>;
  reviews: Review[];
  /** Reviews the couple marked as settled; they come back once their answers change (see `stamps`). */
  settled: Review[];
  /** Review key → its current stamp, for the reviews that can be settled (`canSettle`); the settled table stores it. */
  stamps: Record<string, string>;
}

const newestFirst = (a: StoredAnswer, b: StoredAnswer) => b.submittedAt.localeCompare(a.submittedAt) || b.id.localeCompare(a.id);

/** Review kinds the couple can mark as settled: the counts are already right, only a person can tell. */
export const SETTLES = new Set<Review["kind"]>(["duplicate", "conflict", "over", "unlinked"]);

/** Each kind's key prefix. Keys are stored in the settled table: never change one. */
const KEY_PREFIX: Record<Review["kind"], string> = {
  unlinked: "u",
  ambiguous: "a",
  spans: "s",
  duplicate: "d",
  conflict: "c",
  over: "o",
  extra: "x",
  potentialInvite: "pi",
  potentialPlace: "pp",
};

/** One key per review, stable while the same thing is wrong: its answer, its answers (a duplicate), else its invitation. */
export function reviewKey(r: Review): string {
  const subject = "answerId" in r ? r.answerId : r.kind === "duplicate" ? [...r.answerIds].sort().join("-") : r.inviteId;
  return `${KEY_PREFIX[r.kind]}-${subject}`;
}

/** Whether a review can be settled by hand: an unlinked answer only when it says no („len na vedomie“). */
export const canSettle = (r: Review, answers: Map<string, StoredAnswer>) =>
  SETTLES.has(r.kind) && (r.kind !== "unlinked" || answers.get(r.answerId)?.attending === false);

/**
 * What a settled review was settled at: the versions of the answers it is about
 * (for `over`, every answer on the invitation, and the numbers). Any edit of those
 * answers, or a new answer joining them, changes it.
 */
function reviewStamp(r: Review, answers: Map<string, StoredAnswer>, onInvite: (id: string) => string[]): string {
  const ids = r.kind === "over" ? onInvite(r.inviteId) : reviewAnswers(r);
  const versions = [...ids].sort().map((id) => `${id}@${answers.get(id)?.updatedAt ?? ""}`);
  return r.kind === "over" ? `${versions.join(",")}|${r.coming}/${r.expected}` : versions.join(",");
}

/**
 * Links answers to invitations and counts people. An answer assigned by hand
 * keeps its invitation; otherwise it links only when one of its names is
 * exactly (in any order, without diacritics or titles) a name or the household
 * on one invitation, or, when its names are on several, the respondent's own
 * name is on one of them. Weaker matches („Hanka“ for „Hana“, the surname
 * alone) never link on their own: they become suggestions to confirm.
 * `settled`: review key → the stamp it was settled at (see `Guests.stamps`).
 */
export function resolveGuests(answers: StoredAnswer[], invites: Invite[], settled: Record<string, string> = {}): Guests {
  const byId = new Map(invites.map((i) => [i.id, i]));
  const inviteOf: Record<string, string> = {};
  const how: Record<string, LinkHow> = {};
  const suggestions: Record<string, Suggestion[]> = {};
  const reviews: Review[] = [];
  const strongOf = (names: string[]) => suggestInvites(names, invites).filter((s) => isStrong(s.kind));

  for (const a of answers) {
    if (a.inviteId && byId.has(a.inviteId)) {
      inviteOf[a.id] = a.inviteId;
      how[a.id] = "manual";
      continue;
    }
    if (invites.length === 0) continue;
    const names = [a.name, ...a.party];
    const found = suggestInvites(names, invites);
    const sure = found.filter((s) => isStrong(s.kind));
    // Names on several invitations: the respondent's own one decides; the others' people are then `alsoOn`.
    const own = sure.length > 1 ? strongOf([a.name]) : [];
    const pick = sure.length === 1 ? sure[0] : own.length === 1 ? sure.find((s) => s.inviteId === own[0].inviteId) : undefined;
    if (pick) {
      inviteOf[a.id] = pick.inviteId;
      how[a.id] = "name";
      continue;
    }
    suggestions[a.id] = found.slice(0, 4);
    // Several invitations because one name is on each of them, or because the answer names people from each.
    const sameName = own.length > 1 || names.some((n) => words(n).length > 1 && strongOf([n]).length > 1);
    reviews.push({ kind: sure.length === 0 ? "unlinked" : sameName ? "ambiguous" : "spans", answerId: a.id });
  }

  // A newer answer from the same person on the same invitation replaces the older one entirely.
  const superseded: Record<string, string> = {};
  const linked = new Map<string, StoredAnswer[]>();
  for (const a of answers) {
    if (a.standing === "replaced") superseded[a.id] = "";
    const id = inviteOf[a.id];
    if (id && a.standing !== "replaced") linked.set(id, [...(linked.get(id) ?? []), a]);
  }
  for (const list of linked.values()) {
    const sorted = [...list].sort(newestFirst);
    sorted.forEach((older, i) => {
      const newer = sorted
        .slice(0, i)
        .find((n) => n.submittedAt > older.submittedAt && samePerson(n.name, older.name) && !(older.standing === "keep" && n.submittedAt <= (older.keptAt ?? "")));
      if (newer) superseded[older.id] = newer.id;
    });
  }
  const live = answers.filter((a) => !(a.id in superseded));

  // People, newest answer first, so a correction sent later wins.
  const people: Person[] = [];
  const dropped: Person[] = [];
  const counted: Record<string, number> = {};
  const seen = new Map<string, { name: string; answerId: string }[]>(); // unit → people counted so far
  const repeats = new Map<string, { inviteId: string | null; answerIds: Set<string>; people: string[] }>();
  for (const a of live.filter((x) => x.attending).sort(newestFirst)) {
    const inviteId = inviteOf[a.id] ?? null;
    const inv = inviteId ? byId.get(inviteId) : undefined;
    const unit = inviteId ?? "none";
    const names = a.party.length ? a.party : [a.name];
    const perPerson = a.diets.some(Boolean) || a.dietary === "";
    const excluded = new Set(a.excluded.map(fold));
    const before = seen.get(unit) ?? [];
    const used = new Set<(typeof before)[number]>();
    // Inside one household a one-word name („Filip“) is someone; without an invitation only a full name is.
    const same = (x: string, y: string) => (inviteId ? samePerson(x, y) : personKey(x) !== "" && personKey(x) === personKey(y));
    const mine: Person[] = [];
    names.forEach((name, i) => {
      const person: Person = {
        name,
        kid: a.kids[i] === true,
        household: a.name,
        answerId: a.id,
        slot: i,
        inviteId,
        dietary: perPerson ? (a.diets[i] ?? "") : a.dietary,
        side: inv?.side ?? null,
        group: inv?.group ?? "",
        fit: null,
      };
      if (excluded.has(fold(name))) {
        dropped.push({ ...person, dropped: "excluded" });
        return;
      }
      const first = before.find((s) => s.answerId !== a.id && !used.has(s) && same(s.name, name));
      if (first) {
        used.add(first);
        const r = repeats.get(`${unit}|${first.answerId}`) ?? { inviteId, answerIds: new Set([first.answerId]), people: [] };
        r.answerIds.add(a.id);
        r.people.push(name);
        repeats.set(`${unit}|${first.answerId}`, r);
        return;
      }
      mine.push(person);
    });
    seen.set(unit, [...before, ...mine.map((p) => ({ name: p.name, answerId: a.id }))]);
    counted[a.id] = mine.length;
    people.push(...mine);
  }
  for (const a of answers) counted[a.id] ??= 0;
  for (const r of repeats.values()) reviews.push({ kind: "duplicate", inviteId: r.inviteId, answerIds: [...r.answerIds], people: r.people });

  // Each person against their invitation: named on it, on a free place, or extra.
  const realizedOf = new Map<string, number>();
  for (const inv of invites) {
    const mine = people.filter((p) => p.inviteId === inv.id);
    if (!mine.length) continue;
    // Each listed name stands for one person; sure matches claim theirs first.
    const claimed = new Set<string>();
    const unmatched = new Set(mine);
    // Places without a name: the sure ones are taken first, potential ones wait for confirmation.
    let free = Math.max(0, inv.expected - inv.members.length);
    let maybeFree = inv.potential ? 0 : Math.min(free, inv.potentialSlots);
    free -= maybeFree;
    // An invitation named after its guest („Ján Novák; 1“) lists that guest; without names of its own, they take a place.
    const named = mine.find((p) => compareHousehold(p.name, inv.household) === "exact");
    if (named) {
      named.fit = "listed";
      unmatched.delete(named);
      const m = memberMatch(named.name, inv.members);
      if (m) claimed.add(m.listed);
      else if (free > 0) free--;
      else maybeFree = Math.max(0, maybeFree - 1);
    }
    for (const strongOnly of [true, false])
      for (const p of mine) {
        if (!unmatched.has(p)) continue;
        const m = memberMatch(p.name, inv.members.filter((x) => !claimed.has(x)));
        if (!m || (strongOnly && !isStrong(m.kind) && m.kind !== "first")) continue;
        claimed.add(m.listed);
        unmatched.delete(p);
        p.fit = "listed";
      }
    realizedOf.set(inv.id, inv.potentialMembers.filter((m) => claimed.has(m)).length);
    for (const p of mine) {
      if (p.fit) continue;
      const other = invites.find((o) => o.id !== inv.id && o.members.some((m) => isStrong(comparePerson(p.name, m))));
      // Named on another invitation: never a free place here, so the couple sees it and it isn't counted twice unnoticed.
      if (other) p.alsoOn = other.id;
      if (free > 0 && !other) {
        free--;
        p.fit = "slot";
      } else if (maybeFree > 0 && !other) {
        maybeFree--;
        p.fit = "maybe";
      } else p.fit = "extra";
    }
  }

  // Who waits for confirmation: everyone on a potential invitation, and people in potential places.
  for (const p of people) {
    const inv = p.inviteId ? byId.get(p.inviteId) : undefined;
    if (inv?.potential) p.pending = "invite";
    else if (p.fit === "maybe") p.pending = "place";
  }
  // Someone named on another invitation who is counted there (from an answer of their own) isn't counted twice.
  // Only when they count there: while that invitation is potential, they would be counted nowhere.
  for (const p of people) {
    if (!p.alsoOn || p.pending) continue;
    const there = people.some((q) => q !== p && q.inviteId === p.alsoOn && !q.pending && !q.alsoOn && samePerson(q.name, p.name));
    if (there) p.dropped = "elsewhere";
  }
  const pending: Person[] = [];
  const counting: Person[] = [];
  for (const p of people) {
    if (p.dropped) dropped.push(p);
    else if (p.pending) pending.push(p);
    else counting.push(p);
    if (p.dropped || p.pending) counted[p.answerId]--;
  }
  const extras = new Map<string, Extract<Review, { kind: "extra" }>["people"]>();
  for (const p of counting)
    if (p.fit === "extra" && p.inviteId)
      extras.set(p.inviteId, [...(extras.get(p.inviteId) ?? []), { name: p.name, answerId: p.answerId, ...(p.alsoOn ? { alsoOn: p.alsoOn } : {}) }]);

  // Each invitation: its answers, who is coming, and what doesn't add up.
  const states: Record<string, InviteState> = {};
  for (const inv of invites) states[inv.id] = { status: "waiting", coming: 0, realized: realizedOf.get(inv.id) ?? 0, pending: 0, answerIds: [] };
  for (const a of answers) {
    const id = inviteOf[a.id];
    if (id) states[id].answerIds.push(a.id);
  }
  for (const p of counting) if (p.inviteId) states[p.inviteId].coming++;
  for (const p of pending) if (p.inviteId) states[p.inviteId].pending++;
  const answerById = new Map(answers.map((a) => [a.id, a]));
  for (const inv of invites) {
    const st = states[inv.id];
    const own = st.answerIds.filter((id) => !(id in superseded)).map((id) => answerById.get(id)!);
    if (own.length === 0) continue;
    st.status = st.coming + st.pending > 0 ? "coming" : "declined";
    if (inv.potential) {
      // Everyone said no: nothing to decide, the invitation just shows „Odmietli“.
      if (st.status === "coming")
        reviews.push({ kind: "potentialInvite", inviteId: inv.id, answerIds: own.map((a) => a.id), people: pending.filter((p) => p.inviteId === inv.id).map((p) => p.name) });
      continue;
    }
    const maybe = pending.filter((p) => p.inviteId === inv.id);
    if (maybe.length) reviews.push({ kind: "potentialPlace", inviteId: inv.id, people: maybe.map((p) => ({ name: p.name, answerId: p.answerId })) });
    // A no only contradicts a yes when its respondent is among the people counted as coming.
    const here = counting.filter((p) => p.inviteId === inv.id);
    if (own.some((a) => !a.attending && here.some((p) => samePerson(p.name, a.name))))
      reviews.push({ kind: "conflict", inviteId: inv.id, answerIds: own.map((a) => a.id) });
    const extra = extras.get(inv.id);
    if (extra) reviews.push({ kind: "extra", inviteId: inv.id, coming: st.coming, expected: inv.expected, people: extra });
    else if (st.coming > inv.expected) reviews.push({ kind: "over", inviteId: inv.id, coming: st.coming, expected: inv.expected });
  }

  // Settled by hand while their answers stay as they were.
  const open: Review[] = [];
  const done: Review[] = [];
  const stamps: Record<string, string> = {};
  for (const r of reviews) {
    if (!canSettle(r, answerById)) {
      open.push(r);
      continue;
    }
    const key = reviewKey(r);
    stamps[key] = reviewStamp(r, answerById, (id) => states[id]?.answerIds ?? []);
    (settled[key] === stamps[key] ? done : open).push(r);
  }

  return { inviteOf, how, suggestions, invites: states, superseded, people: counting, pending, dropped, counted, reviews: open, settled: done, stamps };
}

/** The answers that give an answer's review its place on the screen. */
export function reviewAnswers(r: Review): string[] {
  if (r.kind === "extra" || r.kind === "potentialPlace") return [...new Set(r.people.map((p) => p.answerId))];
  return "answerId" in r ? [r.answerId] : "answerIds" in r ? r.answerIds : [];
}

/**
 * Potential people still open on an invitation: everyone on a potential one, unless
 * they all said no; on an active one, its potential places while nobody has answered,
 * then only the ones taken by people waiting for „Potvrdiť“.
 */
export function openPotential(i: Invite, st: Pick<InviteState, "status" | "realized" | "pending"> | undefined): number {
  const status = st?.status ?? "waiting";
  if (i.potential) return status === "declined" ? 0 : i.expected;
  return status === "waiting" ? i.expected - invitedPlaces(i, st?.realized ?? 0) : (st?.pending ?? 0);
}

/** Answers without an invitation the couple still has to look at: not replaced, and not noted as „len na vedomie“. */
export function looseAnswers(answers: StoredAnswer[], g: Guests): StoredAnswer[] {
  const noted = new Set(g.settled.flatMap((r) => (r.kind === "unlinked" ? [r.answerId] : [])));
  return answers.filter((a) => !g.inviteOf[a.id] && !(a.id in g.superseded) && !noted.has(a.id));
}

/**
 * Answer id → its settled reviews that have no invitation to list them under (a „nie“
 * noted „len na vedomie“, the same guests in answers without an invitation), so the
 * answer's details can offer „Vrátiť na kontrolu“.
 */
export function settledWithoutInvite(g: Pick<Guests, "settled">): Map<string, Review[]> {
  const m = new Map<string, Review[]>();
  for (const r of g.settled) if (!("inviteId" in r && r.inviteId)) for (const id of reviewAnswers(r)) m.set(id, [...(m.get(id) ?? []), r]);
  return m;
}

/** Whether someone coming left a diet note that says something (`readDiet`: „nič“ or „-“ is no note). */
export function hasDietNote(a: Pick<StoredAnswer, "attending" | "diets" | "dietary">): boolean {
  if (!a.attending) return false;
  return a.diets.some(Boolean) ? a.diets.some((d) => readDiet(d).noted) : readDiet(a.dietary).noted;
}

/**
 * The households (invitation id, or answer id without one) that asked for the guesthouse:
 * someone counted from an answer that says „áno“. Everyone counted there is on the lodging list.
 */
export function stayAsked(people: Pick<Person, "answerId" | "inviteId">[], answers: Pick<StoredAnswer, "id" | "stay">[]): Set<string> {
  const yes = new Set(answers.filter((a) => a.stay === "yes").map((a) => a.id));
  return new Set(people.filter((p) => yes.has(p.answerId)).map((p) => p.inviteId ?? p.answerId));
}

const isKid = (p: Person) => p.kid;

export interface SideSummary {
  invited: number;
  coming: number;
  declined: number;
  waiting: number;
}

export interface Summary {
  answers: number;
  /** Invitations (or, without one, answers) with someone coming. */
  households: number;
  declinedHouseholds: number;
  /** Answers „nie“ that still count (not replaced by a newer one); one household may send several. */
  declinedAnswers: number;
  guests: number;
  adults: number;
  kids: number;
  /** People with a diet or allergy note. */
  diets: number;
  /** Households coming that would like the guesthouse, and how many people they are. */
  stayHouseholds: number;
  stayPeople: number;
  /** Active invitations, and the people counted on them (see `invitedPlaces`). */
  invitedHouseholds: number;
  invitedPeople: number;
  /**
   * Not yet invited (potential) invitations and everyone on them; they count nowhere until
   * moved to the active ones. One whose answers all said no leaves them (see `openPotential`).
   */
  uninvitedHouseholds: number;
  uninvitedPeople: number;
  /**
   * Potential places still open on active invitations (names marked „možno“ and places without
   * a name) while nobody has answered, then only the ones taken by people waiting for „Potvrdiť“.
   */
  potentialPeople: number;
  waitingHouseholds: number;
  waitingPeople: number;
  /** Answers not linked to any invitation, left to look at (see `looseAnswers`). */
  unlinked: number;
  /** Things to look at (see `Review`). */
  reviews: number;
  /** People per side; answers without an invitation are counted under `none`. Potential places are left out. */
  sides: Record<Side | "none", SideSummary>;
  /** People per invite group, counted like `sides`: the form's groups first, then others, then without a group / invitation. */
  groups: (SideSummary & { label: string })[];
  /** Invitations by their status; the three add up to `invitedHouseholds`. */
  inviteStatus: Record<InviteStatus, number>;
}

export const NO_GROUP = "Bez skupiny";
export const NO_INVITE = "Bez pozvánky";

/** A household for the guesthouse list: an invitation, or an answer without one. */
export interface StayUnit {
  key: string;
  label: string;
  answerId: string;
  inviteId: string | null;
  people: number;
  names: string[];
  contact: string;
  stay: StayInterest;
}

/**
 * Households coming (an invitation, or an answer without one) and their guesthouse
 * answer: „áno“ when any answer counted on it says so, else that of its newest answer.
 * People are the ones counted for that household, so duplicates don't add beds.
 * The lodging list asks the same way (`stayAsked`).
 */
export function stayUnits(answers: StoredAnswer[], invites: Invite[], g = resolveGuests(answers, invites)): StayUnit[] {
  const byId = new Map(invites.map((i) => [i.id, i]));
  const units = new Map<string, StayUnit>();
  for (const a of [...answers].filter((x) => x.attending && (g.counted[x.id] ?? 0) > 0).sort(newestFirst)) {
    const inviteId = g.inviteOf[a.id] ?? null;
    const key = inviteId ?? a.id;
    const inv = inviteId ? byId.get(inviteId) : undefined;
    const unit = units.get(key);
    if (!unit) units.set(key, { key, label: inv?.household ?? a.name, answerId: a.id, inviteId, people: 0, names: [], contact: inv?.contact ?? "", stay: a.stay });
    else if (a.stay === "yes") unit.stay = "yes";
  }
  for (const p of g.people) {
    const u = units.get(p.inviteId ?? p.answerId);
    if (!u) continue;
    u.people++;
    u.names.push(p.name);
  }
  return [...units.values()];
}

export function summarize(answers: StoredAnswer[], invites: Invite[], g = resolveGuests(answers, invites)): Summary {
  const kids = g.people.filter(isKid).length;
  const empty = (): SideSummary => ({ invited: 0, coming: 0, declined: 0, waiting: 0 });
  const sides: Summary["sides"] = { bride: empty(), groom: empty(), both: empty(), none: empty() };
  let waitingHouseholds = 0;
  let waitingPeople = 0;
  let declinedHouseholds = 0;
  const groups = new Map<string, SideSummary>();
  const groupOf = (label: string) => groups.get(label) ?? groups.set(label, empty()).get(label)!;
  const inviteStatus: Record<InviteStatus, number> = { coming: 0, declined: 0, waiting: 0 };
  let invitedHouseholds = 0;
  let invitedPeople = 0;
  let uninvitedHouseholds = 0;
  let uninvitedPeople = 0;
  let potentialPeople = 0;
  for (const inv of invites) {
    const st = g.invites[inv.id];
    // A potential invitation counts nowhere, even with a reply, until it is moved to the active ones;
    // one whose answers all said no leaves the potential ones too.
    if (inv.potential) {
      const open = openPotential(inv, st);
      if (open > 0) uninvitedHouseholds++;
      uninvitedPeople += open;
      continue;
    }
    const invited = invitedPlaces(inv, st.realized);
    invitedHouseholds++;
    invitedPeople += invited;
    potentialPeople += openPotential(inv, st);
    inviteStatus[st.status]++;
    if (st.status === "waiting") {
      waitingHouseholds++;
      waitingPeople += invited;
    } else if (st.status === "declined") declinedHouseholds++;
    for (const s of [sides[inv.side], groupOf(inv.group.trim() || NO_GROUP)]) {
      s.invited += invited;
      if (st.status === "waiting") s.waiting += invited;
      else {
        s.coming += st.coming;
        // People invited but not coming: the declined household, or the part of one that won't come.
        s.declined += Math.max(0, invited - st.coming);
      }
    }
  }
  for (const a of answers.filter((x) => !g.inviteOf[x.id] && !(x.id in g.superseded))) {
    const buckets = [sides.none, groupOf(NO_INVITE)];
    if (a.attending) for (const s of buckets) s.coming += g.counted[a.id] ?? 0;
    else {
      for (const s of buckets) s.declined += 1;
      declinedHouseholds++;
    }
  }
  const rank = (label: string) => {
    const known = (INVITE_GROUPS as readonly string[]).indexOf(label);
    return known >= 0 ? known : label === NO_GROUP ? 98 : label === NO_INVITE ? 99 : 50;
  };
  const units = stayUnits(answers, invites, g);
  const staying = units.filter((u) => u.stay === "yes");
  return {
    answers: answers.length,
    households: units.length,
    declinedHouseholds,
    declinedAnswers: answers.filter((a) => !a.attending && !(a.id in g.superseded)).length,
    guests: g.people.length,
    adults: g.people.length - kids,
    kids,
    diets: g.people.filter((p) => readDiet(p.dietary).noted).length,
    stayHouseholds: staying.length,
    stayPeople: staying.reduce((n, u) => n + u.people, 0),
    invitedHouseholds,
    invitedPeople,
    uninvitedHouseholds,
    uninvitedPeople,
    potentialPeople,
    waitingHouseholds,
    waitingPeople,
    unlinked: invites.length ? looseAnswers(answers, g).length : 0,
    reviews: g.reviews.length,
    sides,
    groups: [...groups]
      .filter(([label, v]) => label !== NO_INVITE || v.coming + v.declined > 0)
      .sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b, "sk"))
      .map(([label, v]) => ({ label, ...v })),
    inviteStatus,
  };
}

const dayOf = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Bratislava" });

/** "YYYY-MM-DD" in Slovak time. */
export const slovakDay = (iso: string | Date) => {
  const d = typeof iso === "string" ? new Date(iso) : iso;
  return Number.isNaN(d.getTime()) ? "" : dayOf.format(d);
};

export interface DayCount {
  day: string;
  yes: number;
  no: number;
  /** Running total of people coming, up to and including this day. */
  people: number;
}

/**
 * Replies per day (Slovak time), from the first reply to `until`, with no gaps;
 * `minDays` pads the start with empty days.
 * People come from `counted` (see `resolveGuests`), so the last day's total is the head count.
 */
export function repliesByDay(answers: StoredAnswer[], until = new Date(), counted?: Record<string, number>, minDays = 0): DayCount[] {
  if (answers.length === 0) return [];
  const per = new Map<string, { yes: number; no: number; people: number }>();
  for (const a of answers) {
    const d = slovakDay(a.submittedAt);
    if (!d) continue;
    const e = per.get(d) ?? { yes: 0, no: 0, people: 0 };
    if (a.attending) {
      e.yes++;
      e.people += counted ? (counted[a.id] ?? 0) : a.guests;
    } else e.no++;
    per.set(d, e);
  }
  const days = [...per.keys()].sort();
  if (days.length === 0) return [];
  const last = [slovakDay(until), days[days.length - 1]].sort()[1];
  const out: DayCount[] = [];
  let total = 0;
  for (let d = new Date(`${days[0]}T12:00:00Z`); ; d.setUTCDate(d.getUTCDate() + 1)) {
    const key = d.toISOString().slice(0, 10);
    const e = per.get(key) ?? { yes: 0, no: 0, people: 0 };
    total += e.people;
    out.push({ day: key, yes: e.yes, no: e.no, people: total });
    if (key >= last || out.length > 1000) break;
  }
  // Real zero days before the first reply, so a young chart still reads as a timeline.
  for (let d = new Date(`${days[0]}T12:00:00Z`); out.length < minDays; ) {
    d.setUTCDate(d.getUTCDate() - 1);
    out.unshift({ day: d.toISOString().slice(0, 10), yes: 0, no: 0, people: 0 });
  }
  return out;
}

/** Everyone coming, one row per person, each person once (see `resolveGuests`). */
export function peopleComing(answers: StoredAnswer[], invites: Invite[], g = resolveGuests(answers, invites)): Person[] {
  return g.people;
}

/** Allergies and diets are read in one place (diet.ts), so every screen and export agrees. */
export { looksLikeAllergy } from "./diet";

/** Days from `now` (Slovak date) to an ISO day; negative once it has passed. */
export function daysUntil(isoDay: string, now = new Date()): number {
  const today = Date.parse(`${slovakDay(now)}T00:00:00Z`);
  return Math.round((Date.parse(`${isoDay}T00:00:00Z`) - today) / 86_400_000);
}

/** CSV for Excel and Sheets: BOM, semicolons (Slovak Excel), quoted cells, formulas neutralised. */
export function toCsv(rows: (string | number)[][]): string {
  const cell = (v: string | number) => {
    let s = String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return "﻿" + rows.map((r) => r.map(cell).join(";")).join("\r\n") + "\r\n";
}
