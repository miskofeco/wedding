import type { Colour, SunDay } from "./types";

// Words for the golden-hour section („Zlatá hodina v Zlatníku“). The times and directions come from the generated
// content/sun.ts, so the sentences hold only what doesn't change with the data.

type Moment = Exclude<keyof SunDay["events"], "sunrise" | "noon">;

export interface LightPhase {
  /** Where the phase begins: the first minute of the section, or one of the evening's moments. */
  from: "start" | Moment;
  name: string;
  /** Shorter name on the sky's own label; null for none. */
  label: string | null;
  /** The phase's flat field in the sky, a colour token. */
  colour: "ivory" | "butter" | "apricot" | "peony" | "blue" | "olive";
  /** What it means for the guests, under the time in the readout. */
  say: string;
}

export const lightPhases: LightPhase[] = [
  { from: "start", name: "Podvečer", label: null, colour: "ivory", say: "Slnko je ešte vysoko nad sadom a hreje." },
  { from: "goldenStart", name: "Zlatá hodina", label: "Zlatá hodina", colour: "butter", say: "Nízke slnko a dlhé teplé tiene. Najkrajšie svetlo dňa." },
  { from: "behindHill", name: "Za kopcom", label: "Za kopcom", colour: "apricot", say: "Slnko zašlo za kopec. Dvor je v mäkkom svetle bez tieňov." },
  { from: "sunset", name: "Západ slnka", label: "Západ", colour: "peony", say: "Slnko zapadá aj za rovným obzorom, obloha ešte svieti." },
  { from: "goldenEnd", name: "Modrá hodina", label: "Modrá hodina", colour: "blue", say: "Krátka chvíľa, keď je všetko modré." },
  { from: "civilDusk", name: "Súmrak", label: "Súmrak", colour: "olive", say: "Zotmie sa a v sade sa rozsvietia svetielka." },
];

/** The moments of the evening, listed on phones and for screen readers; `{moon}` is the moonrise. */
export const lightMoments: { at: Moment; colour: LightPhase["colour"]; text: string }[] = [
  { at: "goldenStart", colour: "butter", text: "Začína zlatá hodina, slnko je 6° nad obzorom." },
  { at: "behindHill", colour: "apricot", text: "Slnko zájde za kopec nad Zlatníkom (odhad podľa terénu)." },
  { at: "sunset", colour: "peony", text: "Západ slnka za rovným obzorom, na severozápade." },
  { at: "goldenEnd", colour: "blue", text: "Začína modrá hodina." },
  { at: "civilDusk", colour: "olive", text: "Zotmie sa, v sade sa rozsvietia svetielka." },
  { at: "night", colour: "olive", text: "Úplná tma. Mesiac vyjde až o {moon}, a ak bude jasno, uvidíte hviezdy." },
];

export const lightIntro = {
  title: "Zlatá hodina v Zlatníku",
  /** {sunset} and {hill} are filled in from the data. */
  lead: "Zlatník má zlato už v mene. Slnko zapadá o {sunset}, za kopec nad dedinou sa však schová už okolo {hill}.",
  slider: "Posuňte čas alebo potiahnite slnko v kruhu",
};

export interface WeatherSlot {
  at: string;
  /** The usual range, °C. */
  lo: number;
  hi: number;
  /** What you'll reach for at that hour: a black drawing on two riso tints. */
  drawing: "sunglasses" | "disco-ball" | "tuxedo-jacket" | "coffee";
  tint: [Colour, Colour];
  /** One short line under the temperature. */
  say: string;
}

/**
 * The day's weather as the history of the days around it tells it, not a forecast: ERA5 via Open-Meteo for the
 * barn's map point, 22 May to 5 June in 2012–2026 (225 days, 5 400 hours), summed up as planning ranges.
 */
export const weather = {
  title: "Počasie v ten deň",
  lead: "Odhad z 15 rokov počasia v Zlatníku koncom mája. Nie je to predpoveď.",
  /** Its first sentence is set in bold. */
  watch: ["Ešte sa môže zmeniť.", "Keď sa svadba priblíži, sledujte predpoveď. Spoľahlivá býva asi týždeň vopred."],
  slots: [
    { at: "Popoludní", lo: 22, hi: 25, drawing: "sunglasses", tint: ["butter", "apricot"], say: "Slnko ešte hreje. Stačí niečo ľahké a slnečné okuliare." },
    { at: "Večer", lo: 17, hi: 19, drawing: "disco-ball", tint: ["apricot", "peony"], say: "Príjemne na večeru aj na tanec." },
    { at: "O 23:00", lo: 14, hi: 16, drawing: "tuxedo-jacket", tint: ["blue", "butter"], say: "Sako, čo celý večer viselo na stoličke, sa konečne hodí." },
    { at: "Nad ránom", lo: 10, hi: 13, drawing: "coffee", tint: ["sage", "blue"], say: "Kto vydrží až do rána, zaslúži si prvú kávu dňa." },
  ] satisfies WeatherSlot[],
  pack: ["Dáždnik do auta", "Topánky aj na trávu"],
};
