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
    // Google lists the church as „Chrám Očisťovania Panny Márie“; a search by our name landed on the parish house.
    mapUrl: "https://share.google/hyHGaPGWRU5QbTGRg",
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
