import Link from "next/link";
import { cn } from "@/lib/utils";
import { PAYER_LABEL, PLACE_LABEL, PLACES, summarizeLodging, type Lodger, type LodgingFilter, type Place } from "@/lib/lodging";
import { CardContent, CardFooter } from "@/components/ui/card";
import { plural } from "./format";
import { Icon, type IconName } from "./Icon";

/** The fill of each place in bars and dots; „Bez miesta“ is hatched, never a fourth hue. */
export const PLACE_FILL: Record<Place | "", string> = { hlinne: "bg-place-hlinne", zlatnik: "bg-place-zlatnik", other: "bg-place-other", "": "adm-hatch" };

const filterHref = (f: LodgingFilter) => `/admin/ubytovanie?vyber=${f}#zoznam`;
const who = (l: Lodger) => (l.kid ? `${l.name} (dieťa)` : l.name);
const ROWS = [...PLACES, ""] as const;
const PAYER_COLS = ["us", "guest", ""] as const;
const SHORT = { us: "My", guest: "Sami", "": "?" } as const;

/**
 * The whole night on one card: how many sleep where and who pays, as one part-of-whole bar
 * over a place × payer table, then what is still open with names. Every line opens the list filtered.
 */
export function LodgingOverview({ staying }: { staying: Lodger[] }) {
  const s = summarizeLodging(staying);

  if (s.people === 0) {
    return (
      <CardContent>
        <p className="text-xs/relaxed text-muted-foreground">
          Zatiaľ tu nikto nie je. Hostia, ktorí v odpovedi chcú penzión, sa sem pridajú sami; ďalších pridáte tlačidlom „Pridať hostí“.
        </p>
      </CardContent>
    );
  }

  const open: { id: LodgingFilter; label: string; icon: IconName; tone: string; people: string[] }[] = [
    { id: "noplace", label: "Bez miesta", icon: "bed", tone: "bg-waiting-soft", people: staying.filter((l) => l.place === "").map(who) },
    { id: "nopayer", label: "Nevieme, kto platí", icon: "message", tone: "bg-review-soft", people: staying.filter((l) => l.payer === "").map(who) },
    {
      id: "other",
      label: "Iné bez upresnenia",
      icon: "home",
      tone: "bg-neutral-soft",
      people: staying.filter((l) => l.place === "other" && !l.placeNote.trim()).map(who),
    },
  ];
  const done = open.every((o) => o.people.length === 0);

  return (
    <>
      <CardContent className="grid gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <section aria-labelledby="where-h" className="flex min-w-0 flex-col gap-4">
          <div className="flex items-baseline justify-between gap-4">
            <h3 id="where-h" className="text-[0.8125rem] font-semibold">
              Kde spia a kto platí
            </h3>
            <p className="text-xs text-muted-foreground tabular-nums">
              <span className="font-heading text-2xl leading-none font-semibold text-foreground lining-nums">{s.people}</span>{" "}
              {plural(s.people, ["človek", "ľudia", "ľudí"])}
            </p>
          </div>

          {/* Part of the whole: one thin bar, 2px gaps; the table carries the values. */}
          <div
            role="img"
            aria-label={ROWS.map((p) => `${PLACE_LABEL[p]} ${s.byPlace[p]}`).join(", ")}
            className="adm-bar flex h-2.5 w-full gap-0.5 overflow-hidden rounded-full print:hidden"
          >
            {ROWS.filter((p) => s.byPlace[p] > 0).map((p, i) => (
              <span
                key={p || "none"}
                className={cn("h-full first:rounded-l-full last:rounded-r-full", PLACE_FILL[p])}
                style={{ flexGrow: s.byPlace[p], flexBasis: 0, ["--i" as string]: i }}
              />
            ))}
          </div>

          <table className="w-full text-[0.8125rem] tabular-nums">
            <caption className="sr-only">Počet ľudí podľa miesta a toho, kto platí</caption>
            <thead>
              <tr className="text-xs text-muted-foreground [&>th]:pb-2 [&>th]:font-medium">
                <th scope="col" className="text-left">
                  Miesto
                </th>
                {PAYER_COLS.map((c) => (
                  <th key={c || "none"} scope="col" className="w-12 text-right sm:w-24">
                    {/* Phones get the short words, so four number columns fit beside the place. */}
                    <span aria-hidden="true" className="sm:hidden">
                      {SHORT[c]}
                    </span>
                    <span className="max-sm:sr-only">{c === "" ? "Nevieme" : PAYER_LABEL[c]}</span>
                  </th>
                ))}
                <th scope="col" className="w-12 text-right sm:w-16">
                  Spolu
                </th>
              </tr>
            </thead>
            <tbody>
              {ROWS.map((p) => {
                const total = s.byPlace[p];
                const label = (
                  <span className="inline-flex items-center gap-2">
                    <span aria-hidden="true" className={cn("size-2.5 shrink-0 rounded-full", PLACE_FILL[p])} />
                    {PLACE_LABEL[p]}
                  </span>
                );
                return (
                  <tr key={p || "none"} className={cn("border-t border-border [&>*]:py-2.5", total === 0 && "text-muted-foreground")}>
                    <th scope="row" className="text-left font-medium">
                      {total === 0 ? (
                        label
                      ) : (
                        <Link
                          href={filterHref(p || "noplace")}
                          className="rounded-sm underline decoration-foreground/25 underline-offset-3 transition-colors hover:decoration-foreground"
                        >
                          {label}
                        </Link>
                      )}
                    </th>
                    {PAYER_COLS.map((c) => (
                      <td key={c || "none"} className={cn("text-right", s.grid[p][c] === 0 && "text-muted-foreground/70")}>
                        {s.grid[p][c]}
                      </td>
                    ))}
                    <td className="text-right font-semibold">{total}</td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-foreground/80 font-semibold [&>*]:pt-2.5">
                <th scope="row" className="text-left">
                  Spolu
                </th>
                {PAYER_COLS.map((c) => (
                  <td key={c || "none"} className="text-right">
                    {s.byPayer[c]}
                  </td>
                ))}
                <td className="text-right">{s.people}</td>
              </tr>
            </tfoot>
          </table>
        </section>

        <section aria-labelledby="open-h" className="flex min-w-0 flex-col gap-3">
          <div className="flex items-baseline justify-between gap-4">
            <h3 id="open-h" className="text-[0.8125rem] font-semibold">
              Čo ešte doriešiť
            </h3>
            {done && (
              <p className="inline-flex items-center gap-1 text-xs font-medium text-coming">
                <Icon name="check" size={14} />
                Všetko rozhodnuté
              </p>
            )}
          </div>
          <ul className="flex flex-col gap-1.5">
            {open.map((n) => {
              const count = n.people.length;
              const body = (
                <>
                  <span
                    aria-hidden="true"
                    className={cn("grid size-8 shrink-0 place-items-center rounded-[10px] text-foreground", count > 0 ? n.tone : "bg-muted text-muted-foreground")}
                  >
                    <Icon name={count > 0 ? n.icon : "check"} size={17} />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="text-[0.8125rem] font-semibold">{n.label}</span>
                    <span className="line-clamp-2 text-xs/relaxed text-muted-foreground">{count > 0 ? n.people.join(", ") : "Nikto"}</span>
                  </span>
                  <span className={cn("font-heading text-2xl leading-none font-semibold tabular-nums lining-nums", count === 0 && "text-muted-foreground")}>{count}</span>
                </>
              );
              return (
                <li key={n.id}>
                  {count > 0 ? (
                    <Link
                      href={filterHref(n.id)}
                      className="adm-press flex items-start gap-3 rounded-lg bg-background/70 p-2.5 transition-colors hover:bg-muted/70 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                    >
                      {body}
                    </Link>
                  ) : (
                    <div className="flex items-start gap-3 rounded-lg p-2.5">{body}</div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      </CardContent>
      <CardFooter>
        <p className="text-xs/relaxed text-muted-foreground">
          Hostia, ktorí v odpovedi chcú penzión, sú tu automaticky. Vaše zmeny majú prednosť, aj keď hosť odpoveď neskôr upraví.
        </p>
      </CardFooter>
    </>
  );
}
