/**
 * The home page's section ids, in page order: each section's `id`, the nav's links and the footer's links use
 * these. (Programme, GoldenHour and Faq still spell theirs out; keep them in step.)
 */
export const SECTION = {
  intro: "uvod",
  programme: "program",
  places: "miesta",
  requests: "prosby",
  map: "mapa",
  palette: "farby",
  goldenHour: "zlata-hodina",
  stay: "ubytovanie",
  faq: "otazky",
  rsvp: "rsvp",
  photos: "fotky",
} as const;

export type SectionId = (typeof SECTION)[keyof typeof SECTION];
