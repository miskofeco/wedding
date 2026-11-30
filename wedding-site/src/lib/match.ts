// Matching a guest's name to a name on the guest list, for Slovak names typed
// by people in a hurry: no diacritics, surname first, „Hanka“ for „Hana“,
// „Nováková“ against the household „Novákovci“, titles, a typo.
// Pure and safe for the client.

/** Lower case without diacritics, single spaces: „Ján  Novák“ and „jan novak“ match. */
export const fold = (s: string) =>
  s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();

/** Words that say nothing about who it is: titles, „ml.“, „rodina“, „a“. */
const NOISE = new Set([
  "a", "and", "s", "so", "rodina", "rod", "manzelia", "manzel", "manzelka", "pan", "pani", "slecna",
  "ing", "mgr", "bc", "mudr", "mvdr", "judr", "phdr", "paeddr", "rndr", "phd", "doc", "prof", "dr", "dipl", "arch", "csc", "mba",
  "ml", "st", "mladsi", "starsi", "jr", "sr",
]);

/** The words of a name, folded, without punctuation and noise. */
export function words(name: string): string[] {
  return fold(name)
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .split(" ")
    .filter((w) => w.length > 0 && !NOISE.has(w));
}

/** Order-free key of a name: „Novák Ján“ and „Ing. Ján Novák“ give the same key. */
export const nameKey = (name: string) => [...words(name)].sort().join(" ");

const GENERATION = new Set(["ml", "st", "mladsi", "starsi", "jr", "sr"]);

/**
 * Who a typed name is, for counting people once: like `nameKey`, but „ml.“
 * and „st.“ stay (father and son are two people), and a single word („Jakub“,
 * „Dieťa“) is nobody in particular: "" means don't merge it with anyone.
 */
export function personKey(name: string): string {
  const all = fold(name).replace(/[^\p{L}\p{N}]+/gu, " ").split(" ").filter(Boolean);
  const kept = all.filter((w) => !NOISE.has(w) || GENERATION.has(w));
  const base = kept.filter((w) => !GENERATION.has(w));
  if (base.length < 2) return "";
  return kept.map((w) => (w === "mladsi" ? "ml" : w === "starsi" ? "st" : w === "jr" ? "ml" : w === "sr" ? "st" : w)).sort().join(" ");
}

/**
 * The shared stem of a Slovak surname: „Nováková“, „Novákovci“ and „Novák“
 * are all „novak“; „Hrušková“ and „Hruška“ both „hrusk“.
 */
export function stem(word: string): string {
  let w = word.replace(/(ovci|ovi|ova|ovej|ovcov)$/, "");
  if (w.length > 3) w = w.replace(/[aeiouy]$/, "");
  return w;
}

/** Edit distance, giving up once it is past `max`. */
export function distance(a: string, b: string, max = 2): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      best = Math.min(best, row[j]);
    }
    if (best > max) return max + 1;
    prev = row;
  }
  return prev[b.length];
}

/** First names that are likely the same person: „Hanka“/„Hana“, „Janko“/„Ján“, „Zuzka“/„Zuzana“, a typo. */
export function sameFirst(a: string, b: string): boolean {
  if (a === b) return true;
  const n = Math.min(a.length, b.length);
  if (n >= 3 && a.slice(0, 3) === b.slice(0, 3)) return true;
  return n >= 3 && distance(a, b, 1) <= 1;
}

/**
 * Surnames that are likely the same family: same stem („Hudec“ and „Hudcová“
 * drop the last e), or one typo in a long one.
 */
export function sameSurname(a: string, b: string): boolean {
  const sa = stem(a);
  const sb = stem(b);
  if (sa.length < 3 || sb.length < 3) return false;
  if (sa === sb) return true;
  const elide = (s: string) => s.replace(/e([^aeiouy])$/, "$1");
  if (elide(sa) === elide(sb)) return true;
  return Math.min(sa.length, sb.length) >= 5 && distance(sa, sb, 1) <= 1;
}

export type MatchKind = "exact" | "similar" | "surname";
export const MATCH_SCORE: Record<MatchKind, number> = { exact: 3, similar: 2, surname: 1 };

/**
 * How well a typed person's name matches a name on the list.
 * exact: the same words in any order; similar: same surname and a likely
 * same first name; surname: only the family matches. `null`: no match.
 */
export function comparePerson(typed: string, listed: string): MatchKind | null {
  const a = words(typed);
  const b = words(listed);
  if (a.length === 0 || b.length === 0) return null;
  if (a.length > 1 && [...a].sort().join(" ") === [...b].sort().join(" ")) return "exact";
  if (a.length < 2 || b.length < 2) return null;
  // First and last word, in the listed order or with the typed one reversed („Novák Ján“).
  const [bf, bl] = [b[0], b[b.length - 1]];
  let best: MatchKind | null = null;
  for (const [af, al] of [
    [a[0], a[a.length - 1]],
    [a[a.length - 1], a[0]],
  ]) {
    if (!sameSurname(al, bl)) continue;
    if (sameFirst(af, bf)) return "similar";
    best = "surname";
  }
  return best;
}

/**
 * A typed name against a household label („Novákovci“, „Rodina Kováčová“):
 * exact when the label is the whole name, surname when the family matches.
 */
export function compareHousehold(typed: string, household: string): MatchKind | null {
  const a = words(typed);
  const h = words(household);
  if (a.length === 0 || h.length === 0) return null;
  if ([...a].sort().join(" ") === [...h].sort().join(" ")) return "exact";
  if (a.length < 2) return null;
  // The family word of a label is its last word („Ján a Eva Novákovci“).
  const family = h[h.length - 1];
  return a.some((w) => sameSurname(w, family)) ? "surname" : null;
}

/** A name on the guest list, ready to compare. */
export interface ListedInvite {
  id: string;
  household: string;
  members: string[];
}

export interface Suggestion {
  inviteId: string;
  kind: MatchKind;
  /** The typed name that matched, and the listed name it matched. */
  typed: string;
  listed: string;
}

/**
 * Every invitation the names of one answer could belong to, best first.
 * Per invitation, its strongest match; ties go to more names matching.
 */
export function suggestInvites(names: string[], invites: ListedInvite[]): Suggestion[] {
  const typed = names.filter((n) => words(n).length > 0);
  const out: (Suggestion & { hits: number })[] = [];
  for (const inv of invites) {
    let best: Suggestion | null = null;
    let hits = 0;
    for (const t of typed) {
      let mine: { kind: MatchKind; listed: string } | null = null;
      for (const m of inv.members) {
        const k = comparePerson(t, m);
        if (k && (!mine || MATCH_SCORE[k] > MATCH_SCORE[mine.kind])) mine = { kind: k, listed: m };
      }
      const hk = compareHousehold(t, inv.household);
      if (hk && (!mine || MATCH_SCORE[hk] > MATCH_SCORE[mine.kind])) mine = { kind: hk, listed: inv.household };
      if (!mine) continue;
      hits++;
      if (!best || MATCH_SCORE[mine.kind] > MATCH_SCORE[best.kind]) best = { inviteId: inv.id, kind: mine.kind, typed: t, listed: mine.listed };
    }
    if (best) out.push({ ...best, hits });
  }
  return out
    .sort((x, y) => MATCH_SCORE[y.kind] - MATCH_SCORE[x.kind] || y.hits - x.hits)
    .map((s) => ({ inviteId: s.inviteId, kind: s.kind, typed: s.typed, listed: s.listed }));
}
