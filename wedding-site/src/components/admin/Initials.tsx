import { cn } from "@/lib/utils";

export type InitialsTone = "coming" | "declined" | "waiting" | "neutral";

const BG: Record<InitialsTone, string> = {
  coming: "bg-coming-soft",
  declined: "bg-declined-soft",
  waiting: "bg-waiting-soft",
  neutral: "bg-muted ring-1 ring-foreground/[0.06] ring-inset",
};

/** First letters of the first two words: „Henka & Matej“ → „HM“. */
export function initialsOf(name: string): string {
  return name
    .replace(/[&,+/]/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
}

/** Initials in a soft disc, tinted by the answer's state. Decorative: the name is always written beside it. */
export function Initials({ name, tone = "neutral", className }: { name: string; tone?: InitialsTone; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn("grid size-9 shrink-0 place-items-center rounded-full text-xs font-semibold text-foreground print:hidden", BG[tone], className)}
    >
      {initialsOf(name)}
    </span>
  );
}

/** A table's name cell: the disc, then the name and whatever sits under it. */
export function Named({ name, tone, wide, children }: { name: string; tone?: InitialsTone; /** A wide table: no disc between tablet and 1280px, where it would push the last column out. */ wide?: boolean; children: React.ReactNode }) {
  return (
    <span className="flex items-center gap-3">
      <Initials name={name} tone={tone} className={cn("size-8 text-[0.6875rem]", wide && "md:hidden xl:grid")} />
      <span className="flex min-w-0 flex-col items-start">{children}</span>
    </span>
  );
}
