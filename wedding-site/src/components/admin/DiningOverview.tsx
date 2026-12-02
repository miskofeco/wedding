import Link from "next/link";
import { cn } from "@/lib/utils";
import { ALLERGEN_LABEL, MENU_LABEL, MENUS, readDiet, summarizeDiets, type Diet, type GuestFilter } from "@/lib/diet";
import type { Person } from "@/lib/records";
import { CardContent, CardFooter } from "@/components/ui/card";
import { MARK_TONE, MENU_FILL, MENU_ICON, NEED_ICON, type MarkTone } from "./DietMarks";
import { plural } from "./format";
import { Icon, type IconName } from "./Icon";

const filterHref = (f: GuestFilter) => `/admin/zoznam?strava=${f}#hostia`;
const who = (p: Person) => (p.kid ? `${p.name} (dieťa)` : p.name);

/**
 * The whole dining picture on one card: portions of each main course by age, then every
 * adjustment with how many and who. Each line opens the guest list filtered to those people.
 */
export function DiningOverview({ people }: { people: Person[] }) {
  const s = summarizeDiets(people);
  const read = people.map((p) => ({ p, d: readDiet(p.dietary) }));
  const names = (test: (d: Diet) => boolean) => read.filter((r) => test(r.d)).map((r) => who(r.p));
  const menuTotal = (m: (typeof MENUS)[number]) => s.menu[m].adults + s.menu[m].kids;

  const needs: { id: GuestFilter; label: string; icon: IconName; tone: MarkTone; people: string[]; extra?: string }[] = [
    {
      id: "alert",
      label: "Alergie a intolerancie",
      icon: "warning",
      tone: "alert",
      people: names((d) => d.alert),
      extra: s.allergens.map((a) => `${ALLERGEN_LABEL[a.id]} ${a.count}`).join(" · "),
    },
    { id: "gluten", label: "Bez lepku", icon: NEED_ICON.gluten, tone: "gluten", people: names((d) => d.needs.includes("gluten")) },
    { id: "lactose", label: "Bez laktózy", icon: NEED_ICON.lactose, tone: "lactose", people: names((d) => d.needs.includes("lactose")) },
    { id: "other", label: "Iné požiadavky", icon: "message", tone: "other", people: names((d) => d.other) },
  ];

  if (s.total === 0) {
    return (
      <CardContent>
        <p className="text-xs/relaxed text-muted-foreground">Prehľad sa naplní, keď prvý hosť potvrdí účasť.</p>
      </CardContent>
    );
  }

  return (
    <>
      <CardContent className="grid gap-x-10 gap-y-8 lg:grid-cols-2">
        <section aria-labelledby="menu-h" className="flex min-w-0 flex-col gap-4">
          <div className="flex items-baseline justify-between gap-4">
            <h3 id="menu-h" className="text-[0.8125rem] font-semibold">
              Hlavné jedlo
            </h3>
            <p className="text-xs text-muted-foreground tabular-nums">
              <span className="font-heading text-2xl leading-none font-semibold text-foreground lining-nums">{s.total}</span>{" "}
              {plural(s.total, ["porcia", "porcie", "porcií"])}
            </p>
          </div>

          {/* Part of the whole: one thin bar, 2px gaps, the numbers in the table below carry the values. */}
          <div
            role="img"
            aria-label={MENUS.map((m) => `${MENU_LABEL[m]} ${menuTotal(m)}`).join(", ")}
            className="adm-bar flex h-2.5 w-full gap-0.5 overflow-hidden rounded-full print:hidden"
          >
            {MENUS.filter((m) => menuTotal(m) > 0).map((m) => (
              <span key={m} className={cn("h-full first:rounded-l-full last:rounded-r-full", MENU_FILL[m])} style={{ flexGrow: menuTotal(m), flexBasis: 0 }} />
            ))}
          </div>

          <table className="w-full text-[0.8125rem] tabular-nums">
            <caption className="sr-only">Porcie hlavného jedla podľa veku</caption>
            <thead>
              <tr className="text-xs text-muted-foreground [&>th]:pb-2 [&>th]:font-medium">
                <th scope="col" className="text-left">
                  Menu
                </th>
                <th scope="col" className="w-20 text-right">
                  Dospelí
                </th>
                <th scope="col" className="w-20 text-right">
                  Deti
                </th>
                <th scope="col" className="w-20 text-right">
                  Spolu
                </th>
              </tr>
            </thead>
            <tbody>
              {MENUS.map((m) => {
                const total = menuTotal(m);
                const label = (
                  <span className="inline-flex items-center gap-2">
                    <span aria-hidden="true" className={cn("size-2.5 shrink-0 rounded-full", MENU_FILL[m])} />
                    <Icon name={MENU_ICON[m]} size={16} className="text-muted-foreground" />
                    {MENU_LABEL[m]}
                  </span>
                );
                return (
                  <tr key={m} className={cn("border-t border-border [&>*]:py-2.5", total === 0 && "text-muted-foreground")}>
                    <th scope="row" className="text-left font-medium">
                      {m === "standard" || total === 0 ? (
                        label
                      ) : (
                        <Link href={filterHref(m)} className="rounded-sm underline decoration-foreground/25 underline-offset-3 transition-colors hover:decoration-foreground">
                          {label}
                        </Link>
                      )}
                    </th>
                    <td className="text-right">{s.menu[m].adults}</td>
                    <td className="text-right">{s.menu[m].kids}</td>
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
                <td className="text-right">{s.adults}</td>
                <td className="text-right">{s.kids}</td>
                <td className="text-right">{s.total}</td>
              </tr>
            </tfoot>
          </table>
        </section>

        <section aria-labelledby="needs-h" className="flex min-w-0 flex-col gap-3">
          <div className="flex items-baseline justify-between gap-4">
            <h3 id="needs-h" className="text-[0.8125rem] font-semibold">
              Úpravy a alergie
            </h3>
            <p className="text-xs text-muted-foreground tabular-nums">
              {s.noted} {plural(s.noted, ["človek", "ľudia", "ľudí"])} s poznámkou
            </p>
          </div>
          <ul className="flex flex-col gap-1.5">
            {needs.map((n) => {
              const count = n.people.length;
              const body = (
                <>
                  <span aria-hidden="true" className={cn("grid size-8 shrink-0 place-items-center rounded-[10px] text-foreground", count > 0 ? MARK_TONE[n.tone] : "bg-muted text-muted-foreground")}>
                    <Icon name={n.icon} size={17} />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="text-[0.8125rem] font-semibold">{n.label}</span>
                    {count > 0 ? (
                      <>
                        {n.extra && <span className="text-xs font-medium text-foreground">{n.extra}</span>}
                        <span className="line-clamp-2 text-xs/relaxed text-muted-foreground">{n.people.join(", ")}</span>
                      </>
                    ) : (
                      <span className="text-xs text-muted-foreground">Nikto</span>
                    )}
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
          Označenia sú odhad podľa slov v poznámke hosťa. Kuchyňa dostane aj celý text, ten rozhoduje.
        </p>
      </CardFooter>
    </>
  );
}
