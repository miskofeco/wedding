/** The three states an invitation or a person can be in, in chart order, with their legend swatch. */
export const STATUS_PARTS = [
  { key: "coming", label: "Prídu" },
  { key: "declined", label: "Neprídu" },
  { key: "waiting", label: "Čakáme" },
] as const;

export const STATUS_SWATCH = { coming: "bg-coming", declined: "bg-declined", waiting: "bg-waiting" } as const;
