const dateFormat = new Intl.DateTimeFormat("sk-SK", { day: "numeric", month: "long", timeZone: "Europe/Bratislava" });

/** "2027-04-30" → "30. apríla" */
export function formatDayMonth(iso: string): string {
  return dateFormat.format(new Date(`${iso}T12:00:00Z`));
}

/** "4" → "4 km", 2.5 → "2,5 km" */
export function formatKm(km: number): string {
  return `${km.toLocaleString("sk-SK")} km`;
}

/**
 * Slovak line breaks: a one-letter word (v, k, s, z, a, o, u, i) stays with the next word, and a day or
 * month number with what follows („29. mája“, „29. 05. 2027“). Only for text shown, never for URLs.
 */
export function tie(text: string): string {
  return text.replace(/(?<=^|[\s(„])([vkszaoui]) /giu, "$1 ").replace(/(?<=\b\d{1,2}\.) (?=[\p{L}\d])/gu, " ");
}

// Deterministic date and time parts (same output on server and client).
const stamp = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Bratislava",
  day: "numeric",
  month: "numeric",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** ISO → its day, month, year, hour and minute in Slovak time, or null for an invalid date. */
export function stampParts(iso: string): Record<string, string> | null {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return Object.fromEntries(stamp.formatToParts(d).map((x) => [x.type, x.value]));
}

/** ISO → "24. 10. 2026, 17:34" in Slovak time. */
export function formatStamp(iso: string): string {
  const p = stampParts(iso);
  return p ? `${p.day}. ${p.month}. ${p.year}, ${p.hour}:${p.minute}` : "";
}
