import type { PaletteColour } from "./types";

// Meanings and the dress-code stance in `paletteIntro` are proposals to confirm.
export const paletteIntro =
  "Každá farba jari má na svadbe svoje miesto. Ak sa chcete zladiť, budeme radi. Podmienka to nie je.";

// In this order the colours dress the women in public/gowns.svg from the left, the bride third.
export const palette: PaletteColour[] = [
  { colour: "sage", name: "Šalviová", meaning: "Zelené tóny jarnej záhrady." },
  { colour: "peony", name: "Pivonková", meaning: "Kvety na jarných lúkach." },
  { colour: "apricot", name: "Marhuľová", meaning: "Teplé tóny jarného podvečera." },
  { colour: "butter", name: "Maslovožltá", meaning: "Májové slnko a lúčne kvety." },
  { colour: "linen", name: "Prírodný ľan", meaning: "Drevo stodoly a stromov." },
  { colour: "blue", name: "Holubia modrá", meaning: "Večerná obloha nad stodolou." },
];
