// Matching a guest's name to a name on the guest list, for Slovak names typed
// by people in a hurry: no diacritics, surname first, „Barča“ or „Baška“ for
// „Barbora“, a first name alone next to someone with a surname, „Nováková“
// against the household „Novákovci“, titles, a typo.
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

/**
 * Slovak first names and the forms people actually type for them, folded
 * (no diacritics). Each group is one name: „Barča“, „Baška“ and „Bára“ are
 * „Barbora“. Forms shared by two names („Peťa“, „Dano“/„Dani“, „Maťo“) are
 * left out on purpose, so a lookup never joins two different people.
 */
const NICKNAMES: Record<string, string[]> = {
  adam: ["adamko"],
  adela: ["adelka"],
  alena: ["alenka"],
  alexandra: ["saska", "sasa", "alexa"],
  andrea: ["andrejka"],
  andrej: ["andrejko"],
  anna: ["anka", "anicka", "ancka", "anca", "aninka"],
  barbora: ["bara", "barca", "barka", "baska", "barborka", "barbi"],
  beata: ["beatka", "bea"],
  branislav: ["brano", "branko"],
  daniel: ["danko", "danielko"],
  daniela: ["danka", "danca", "danielka"],
  david: ["davidko", "davo"],
  denisa: ["deniska", "denca"],
  dominik: ["dominiko", "domko"],
  dominika: ["domca", "dominicka"],
  ema: ["emka", "emicka"],
  eva: ["evka", "evicka", "evca"],
  filip: ["filipko", "fifo"],
  frantisek: ["fero", "ferko", "franto", "frantisko"],
  gabriela: ["gabika", "gabka", "gabi"],
  hana: ["hanka", "hanicka", "hanca"],
  helena: ["helenka", "hela"],
  ivana: ["ivka", "ivanka"],
  jakub: ["kubo", "kubko", "kuba", "jakubko"],
  jan: ["jano", "janko", "janik", "janicko"],
  jana: ["janka", "janicka", "janca"],
  jozef: ["jozo", "jozko", "jozino"],
  juraj: ["jurko", "juro", "jurik", "durko", "duro"],
  katarina: ["katka", "kata", "katarinka", "kaca", "kacka"],
  klaudia: ["klaudka", "klau"],
  kristina: ["kika", "kristinka"],
  ladislav: ["laco", "lacko", "lado"],
  lubica: ["lubka", "luba"],
  lubomir: ["lubo", "lubko"],
  lucia: ["lucka", "luci", "lucinka"],
  lukas: ["luki", "lukasko", "lukasik"],
  magdalena: ["magda", "magdalenka", "majda"],
  maria: ["majka", "marienka", "mara"],
  marian: ["maros", "majo", "marianko"],
  martina: ["martinka"],
  martin: ["martinko", "tino"],
  matej: ["matejko", "matko"],
  michaela: ["misa", "miska", "michaelka"],
  michal: ["miso", "misko", "michalko"],
  miroslav: ["miro", "mirko"],
  miroslava: ["mirka"],
  monika: ["monca", "monka", "moni"],
  natalia: ["nata", "natalka", "nati"],
  nikola: ["niki", "nikolka"],
  ondrej: ["ondro", "ondrejko", "ondris"],
  patrik: ["pato", "patko"],
  pavol: ["palo", "palko", "palino", "pavlik"],
  peter: ["peto", "petko", "petrik"],
  petra: ["petka", "petrulka"],
  radoslav: ["rado", "radko"],
  rastislav: ["rasto", "rastik"],
  renata: ["renatka", "rena"],
  richard: ["riso", "risko"],
  robert: ["robo", "robko", "robi"],
  samuel: ["samo", "samko"],
  sara: ["sarka"],
  silvia: ["silva", "silvka"],
  simona: ["simonka", "simca"],
  sona: ["sonka", "sonicka"],
  stanislav: ["stano", "stanko"],
  stefan: ["stevo", "stefko"],
  tatiana: ["tana", "tanka", "tanicka"],
  terezia: ["tereza", "terka", "terezka"],
  tomas: ["tomi", "tomasko", "tomik", "tomo"],
  veronika: ["veronka", "verca", "verka"],
  viera: ["vierka"],
  vladimir: ["vlado", "vladko"],
  zdenka: ["zdena"],
  zuzana: ["zuzka", "zuza", "zuzi", "zuzanka"],
};

const NICK = new Map<string, string>();
for (const [name, forms] of Object.entries(NICKNAMES)) {
  NICK.set(name, name);
  for (const f of forms) NICK.set(f, name);
}

/** One first name for all its known forms: „barca“, „baska“ → „barbora“. Unknown words stay as they are. */
export const firstKey = (word: string) => NICK.get(word) ?? word;

/** Order-free key of a name: „Novák Ján“ and „Ing. Ján Novák“ give the same key. */
export const nameKey = (name: string) => [...words(name)].sort().join(" ");

const GENERATION = new Set(["ml", "st", "mladsi", "starsi", "jr", "sr"]);

/**
 * Who a typed name is, for counting people once: like `nameKey`, but „ml.“
 * and „st.“ stay (father and son are two people), known nicknames become the
 * name („Barča“ is „Barbora“), and a single word („Jakub“, „Dieťa“) is nobody
 * in particular: "" means don't merge it with anyone.
 */
export function personKey(name: string): string {
  const all = fold(name).replace(/[^\p{L}\p{N}]+/gu, " ").split(" ").filter(Boolean);
  const kept = all.filter((w) => !NOISE.has(w) || GENERATION.has(w));
  const base = kept.filter((w) => !GENERATION.has(w));
  if (base.length < 2) return "";
  return kept.map((w) => (w === "mladsi" ? "ml" : w === "starsi" ? "st" : w === "jr" ? "ml" : w === "sr" ? "st" : firstKey(w))).sort().join(" ");
}

/** A name full enough to tell who it is: a first name and a surname (see `personKey`). */
export const isFullName = (name: string) => personKey(name) !== "";

const hasGeneration = (name: string) => fold(name).replace(/[^\p{L}\p{N}]+/gu, " ").split(" ").some((w) => GENERATION.has(w));

/**
 * Whether two names in the answers to one invitation stand for the same person:
 * the same `personKey`, or a one-word name („Filip“, „Filipko“) and a name with
 * that first name („Filip Novák“). Only for names already known to belong to one
 * household; across households a one-word name is nobody in particular.
 */
export function samePerson(a: string, b: string): boolean {
  const ka = personKey(a);
  const kb = personKey(b);
  if (ka && kb) return ka === kb;
  // „Ján ml.“ next to „Ján Novák“ may be father and son.
  if (hasGeneration(a) || hasGeneration(b)) return false;
  const wa = words(a);
  const wb = words(b);
  if (wa.length === 0 || wb.length === 0) return false;
  if (wa.length > 1 && wb.length > 1) return false;
  const [one, other] = wa.length === 1 ? [wa[0], wb] : [wb[0], wa];
  const first = firstKey(one);
  // The listed order („Filip Novák“), or a known first name last („Novák Filip“).
  return first === firstKey(other[0]) || (other.length > 1 && NICK.has(other[other.length - 1]) && first === firstKey(other[other.length - 1]));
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
  return sameStem(a, b) || (Math.min(stem(a).length, stem(b).length) >= 5 && distance(stem(a), stem(b), 1) <= 1);
}

/** Forms of one surname without a typo: „Novák“, „Nováková“, „Novákovci“; „Hudec“ and „Hudcová“. */
function sameStem(a: string, b: string): boolean {
  const sa = stem(a);
  const sb = stem(b);
  if (sa.length < 3 || sb.length < 3) return false;
  const elide = (s: string) => s.replace(/e([^aeiouy])$/, "$1");
  return sa === sb || elide(sa) === elide(sb);
}

/**
 * exact: the same words in any order. alias: the same person for sure enough to
 * link on its own (a known nickname, or the same first name with another form of
 * the surname). similar: same surname and a likely first name (a shared start, a
 * typo): a guess to confirm. surname: only the family matches. first: a first
 * name typed alone matches; only meaningful inside an invitation already found.
 */
export type MatchKind = "exact" | "alias" | "similar" | "surname" | "first";
export const MATCH_SCORE: Record<MatchKind, number> = { exact: 5, alias: 4, similar: 3, surname: 2, first: 1 };
/** Kinds sure enough to link an answer without asking. */
export const isStrong = (k: MatchKind | null | undefined) => k === "exact" || k === "alias";

/** How well a typed person's name matches a name on the list; `null`: no match. */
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
    // Sure only without a typo in the surname: „Nosák“ for „Novák“ may be someone else.
    if (firstKey(af) === firstKey(bf) && sameStem(al, bl)) return "alias";
    if (firstKey(af) === firstKey(bf)) best = "similar";
    else if (sameFirst(af, bf)) best = "similar";
    else best ??= "surname";
  }
  return best;
}

/**
 * A first name typed alone („Barča“) against a listed person: "first" when it is
 * their first name (or its known or likely form), else `null`. Never enough to
 * find an invitation by itself.
 */
export function compareFirst(typed: string, listed: string): MatchKind | null {
  const a = words(typed);
  const b = words(listed);
  if (a.length !== 1 || b.length === 0) return null;
  const t = a[0];
  // A one-word name on the list („Barča“, „Teta Mária“ reads as „teta maria“) matches its own form.
  if (b.length === 1) return firstKey(t) === firstKey(b[0]) ? "first" : null;
  const f = b[0];
  if (firstKey(t) === firstKey(f) || (t.length >= 3 && sameFirst(t, f))) return "first";
  // Listed surname first („Kováčová Barbora“): only a known first name may match the last word, so a surname typed alone never does.
  if (NICK.has(t) && firstKey(t) === firstKey(b[b.length - 1])) return "first";
  return null;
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
 * A one-word name borrows the surname of someone else in the answer
 * („Barča“ with „Peter Kováč“ is tried as „Barča Kováč“); without one it can
 * only hint ("first").
 */
export function suggestInvites(names: string[], invites: ListedInvite[]): Suggestion[] {
  const typed = names.filter((n) => words(n).length > 0);
  const surnames = [...new Set(typed.map(words).filter((w) => w.length > 1).map((w) => w[w.length - 1]))];
  const out: (Suggestion & { hits: number })[] = [];
  for (const inv of invites) {
    let best: Suggestion | null = null;
    let hits = 0;
    for (const t of typed) {
      const single = words(t).length === 1;
      let mine: { kind: MatchKind; listed: string } | null = null;
      const take = (k: MatchKind | null, listed: string) => {
        if (k && (!mine || MATCH_SCORE[k] > MATCH_SCORE[mine.kind])) mine = { kind: k, listed };
      };
      for (const m of inv.members) {
        if (!single) take(comparePerson(t, m), m);
        else {
          take(compareFirst(t, m), m);
          // The surname of a companion makes a nickname a full name; a weaker result stays a hint.
          for (const sn of surnames) {
            const k = comparePerson(`${t} ${sn}`, m);
            if (isStrong(k)) take("alias", m);
          }
        }
      }
      take(compareHousehold(t, inv.household), inv.household);
      if (!mine) continue;
      const found = mine as { kind: MatchKind; listed: string };
      hits++;
      if (!best || MATCH_SCORE[found.kind] > MATCH_SCORE[best.kind]) best = { inviteId: inv.id, kind: found.kind, typed: t, listed: found.listed };
    }
    if (best) out.push({ ...best, hits });
  }
  return out
    .sort((x, y) => MATCH_SCORE[y.kind] - MATCH_SCORE[x.kind] || y.hits - x.hits)
    .map((s) => ({ inviteId: s.inviteId, kind: s.kind, typed: s.typed, listed: s.listed }));
}

/**
 * The listed name a person in an answer stands for, among an invitation's
 * names: full names by `comparePerson` (not the surname alone), one-word names
 * by `compareFirst`. `null` when none.
 */
export function memberMatch(name: string, members: string[]): { listed: string; kind: MatchKind } | null {
  const single = words(name).length === 1;
  let best: { listed: string; kind: MatchKind } | null = null;
  const key = nameKey(name);
  for (const m of members) {
    const k = key && key === nameKey(m) ? "exact" : single ? compareFirst(name, m) : comparePerson(name, m);
    if (!k || k === "surname") continue;
    if (!best || MATCH_SCORE[k] > MATCH_SCORE[best.kind]) best = { listed: m, kind: k };
  }
  return best;
}
