import type { Place } from "./types";

// The ceremony moved to Skrabské's one church, the Roman Catholic Presentation of the Lord.
// `at`: geocoded on OpenStreetMap (Nominatim): the barn Oct 2026, the church Nov 2026.
export const places: Record<Place["id"], Place> = {
  church: {
    id: "church",
    title: ["Sobáš", "v Skrabskom"],
    town: "Skrabské",
    name: "Kostol Obetovania Pána",
    address: "Skrabské 150, 094 33 Skrabské",
    time: "15:00",
    mapUrl: "https://www.google.com/maps/search/?api=1&query=Kostol+Obetovania+P%C3%A1na%2C+Skrabsk%C3%A9+150%2C+094+33+Skrabsk%C3%A9",
    at: [49.00772, 21.57673],
  },
  venue: {
    id: "venue",
    title: ["Oslava", "v Zlatníku"],
    town: "Zlatník",
    name: "Stodola Zlatník",
    address: "Zlatník 28, 094 33 Zlatník",
    time: null,
    mapUrl: "https://share.google/ls1YExMm0Hoebozki",
    at: [48.96848, 21.54797],
  },
};
