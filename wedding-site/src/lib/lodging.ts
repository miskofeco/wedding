// Accommodation for the wedding night: who sleeps where and who pays for it.
// The list starts from the RSVP („Záujem o penzión: áno“, per household) and the
// couple's own changes on top: people added or removed, a place and a payer each.
// Pure and safe for the client (no secrets, no database).
import { fold, stayAsked, type Invite, type Person, type StoredAnswer } from "./records";

export const PLACES = ["hlinne", "zlatnik", "other"] as const;
export type Place = (typeof PLACES)[number];
export const isPlace = (v: unknown): v is Place => PLACES.includes(v as Place);
export const PLACE_LABEL: Record<Place | "", string> = { hlinne: "Penzión Hlinné", zlatnik: "Zlatník", other: "Iné", "": "Bez miesta" };

export const PAYERS = ["us", "guest"] as const;
export type Payer = (typeof PAYERS)[number];
export const isPayer = (v: unknown): v is Payer => PAYERS.includes(v as Payer);
export const PAYER_LABEL: Record<Payer | "", string> = { us: "Platíme my", guest: "Platia sami", "": "Nerozhodnuté" };

export const LODGING_LIMITS = { name: 100, household: 100, note: 120, targets: 40 } as const;

/** One stored row: the couple's decision about one person. */
export interface LodgingRow {
  id: string;
  /** The answer the person came from; `null` for someone added by name only. */
  answerId: string | null;
  inviteId: string | null;
  /** The person's name when the row was written: finds them again if their answer is re-sent or reordered. */
  name: string;
  /** For people added by name only: the line they are grouped under. */
  household: string;
  /** `false`: removed from the list although their RSVP asked for a room. */
  listed: boolean;
  place: Place | "";
  /** What „Iné“ means: another guesthouse, a relative's flat. */
  placeNote: string;
  payer: Payer | "";
  updatedAt: string;
}

export interface Lodger {
  /** Row id, or `p:<answer>:<slot>` for someone from the RSVP with no decision stored yet. */
  key: string;
  rowId: string | null;
  name: string;
  kid: boolean;
  household: string;
  /** People sharing this sleep together: their invitation, their answer, or the typed household. */
  groupKey: string;
  /** „rsvp“ asked for it in the RSVP, „added“ the couple added from the guests, „manual“ someone typed in. */
  source: "rsvp" | "added" | "manual";
  place: Place | "";
  placeNote: string;
  payer: Payer | "";
}

export interface Lodging {
  staying: Lodger[];
  /** People coming who are not on the list: they can be added. */
  candidates: Person[];
  /** Decisions about people who are no longer coming (their answer changed or was deleted). */
  stale: LodgingRow[];
}

export const personKey = (p: Pick<Person, "answerId" | "slot">) => `p:${p.answerId}:${p.slot}`;
/** People who sleep together: their invitation, or their answer when it has none. */
export const groupOf = (p: Pick<Person, "answerId" | "inviteId">) => `g:${p.inviteId ?? p.answerId}`;
/** The invitation's household name („Novákovci“), or the respondent's name without one. */
export const householdOf = (p: Pick<Person, "household" | "inviteId">, named: Map<string, string>) => (p.inviteId && named.get(p.inviteId)) || p.household;

/**
 * Matches stored rows to the people coming. A row belongs to the person with the same
 * name in the same answer; failing that (they re-sent the RSVP, or a newer answer now
 * counts them) the same name on the same invitation; failing that the only person
 * with that name. Each row and each person is matched once.
 */
export function matchRows(people: Person[], rows: LodgingRow[]): Map<string, LodgingRow> {
  const linked = rows.filter((r) => r.answerId);
  const taken = new Set<string>();
  const out = new Map<string, LodgingRow>();
  const counts = new Map<string, number>();
  for (const p of people) counts.set(fold(p.name), (counts.get(fold(p.name)) ?? 0) + 1);
  const passes: ((p: Person, r: LodgingRow) => boolean)[] = [
    (p, r) => r.answerId === p.answerId,
    (p, r) => !!r.inviteId && r.inviteId === p.inviteId,
    (p) => counts.get(fold(p.name)) === 1,
  ];
  for (const pass of passes) {
    for (const p of people) {
      const key = personKey(p);
      if (out.has(key)) continue;
      // Newest decision first, should two rows ever claim one person.
      const hit = linked
        .filter((r) => !taken.has(r.id) && fold(r.name) === fold(p.name) && pass(p, r))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
      if (hit) {
        out.set(key, hit);
        taken.add(hit.id);
      }
    }
  }
  return out;
}

/**
 * Who sleeps where. Someone is on the list when their household asked for a room in the
 * RSVP or the couple added them, and the couple hasn't removed them. The couple's
 * decision wins over a later RSVP change either way.
 */
export function resolveLodging(
  people: Person[],
  answers: Pick<StoredAnswer, "id" | "stay">[],
  rows: LodgingRow[],
  invites: Pick<Invite, "id" | "household">[] = [],
): Lodging {
  const named = new Map(invites.map((i) => [i.id, i.household]));
  // One „áno“ asks for the whole household, as in the overview's count (records.ts `stayUnits`).
  const asked = stayAsked(people, answers);
  const matched = matchRows(people, rows);
  const staying: Lodger[] = [];
  const candidates: Person[] = [];
  for (const p of people) {
    const row = matched.get(personKey(p));
    const fromRsvp = asked.has(p.inviteId ?? p.answerId);
    if (!(row ? row.listed : fromRsvp)) {
      candidates.push(p);
      continue;
    }
    staying.push({
      key: row?.id ?? personKey(p),
      rowId: row?.id ?? null,
      name: p.name,
      kid: p.kid,
      household: householdOf(p, named),
      groupKey: groupOf(p),
      source: fromRsvp ? "rsvp" : "added",
      place: row?.place ?? "",
      placeNote: row?.placeNote ?? "",
      payer: row?.payer ?? "",
    });
  }
  const used = new Set([...matched.values()].map((r) => r.id));
  for (const r of rows) {
    if (r.answerId || !r.listed) continue;
    const household = r.household || r.name;
    staying.push({
      key: r.id,
      rowId: r.id,
      name: r.name,
      kid: false,
      household,
      groupKey: `m:${fold(household)}`,
      source: "manual",
      place: r.place,
      placeNote: r.placeNote,
      payer: r.payer,
    });
  }
  const stale = rows.filter((r) => r.answerId && r.listed && !used.has(r.id));
  return { staying, candidates, stale };
}

export interface LodgingSummary {
  people: number;
  kids: number;
  households: number;
  /** People per place × payer; "" is undecided on both axes. */
  grid: Record<Place | "", Record<Payer | "", number>>;
  byPlace: Record<Place | "", number>;
  byPayer: Record<Payer | "", number>;
  /** „Iné“ without saying where. */
  otherUnnamed: number;
}

export function summarizeLodging(staying: Lodger[]): LodgingSummary {
  const row = () => ({ us: 0, guest: 0, "": 0 });
  const grid: LodgingSummary["grid"] = { hlinne: row(), zlatnik: row(), other: row(), "": row() };
  const byPlace = { hlinne: 0, zlatnik: 0, other: 0, "": 0 };
  const byPayer = { us: 0, guest: 0, "": 0 };
  for (const l of staying) {
    grid[l.place][l.payer]++;
    byPlace[l.place]++;
    byPayer[l.payer]++;
  }
  return {
    people: staying.length,
    kids: staying.filter((l) => l.kid).length,
    households: new Set(staying.map((l) => l.groupKey)).size,
    grid,
    byPlace,
    byPayer,
    otherUnnamed: staying.filter((l) => l.place === "other" && !l.placeNote.trim()).length,
  };
}

/** One-of filters on the list; in the address as ?vyber=. */
export const LODGING_FILTERS = ["all", "hlinne", "zlatnik", "other", "noplace", "us", "guest", "nopayer"] as const;
export type LodgingFilter = (typeof LODGING_FILTERS)[number];

export function matchesLodging(f: LodgingFilter, l: Lodger): boolean {
  switch (f) {
    case "all":
      return true;
    case "noplace":
      return l.place === "";
    case "nopayer":
      return l.payer === "";
    case "us":
    case "guest":
      return l.payer === f;
    default:
      return l.place === f;
  }
}
