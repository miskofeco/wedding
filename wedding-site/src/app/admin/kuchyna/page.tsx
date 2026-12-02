import type { Metadata } from "next";
import Link from "next/link";
import { site } from "@/content";
import { ALLERGEN_LABEL, MENU_LABEL, MENUS, NEED_LABEL, readDiet, summarizeDiets, type Diet } from "@/lib/diet";
import { slovakDay, type Person } from "@/lib/records";
import { DietMarks, MENU_FILL, MENU_ICON } from "@/components/admin/DietMarks";
import { formatDay, plural } from "@/components/admin/format";
import { Icon } from "@/components/admin/Icon";
import { PrintButton } from "@/components/admin/PrintButton";
import { Button } from "@/components/ui/button";
import { cn } from "cn";
import { loadBoard } from "../data";

// The browser names the saved PDF after the title.
export const metadata: Metadata = { title: `Kuchyňa – svadba ${site.dateLabel}` };

const sk = (a: string, b: string) => a.localeCompare(b, "sk");
type Row = Person & { diet: Diet };

/**
 * The catering report: one A4 sheet (more only when many people have notes) with the portions
 * of each main course, the adjustments, and every person with a note in full. Only name, age
 * and diet leave the house, as the RSVP privacy note promises. Saved as PDF through the browser's
 * print dialog, which keeps the site's fonts and every Slovak letter.
 */
export default async function KitchenReport() {
  const board = await loadBoard();
  const people = board.guests.people;
  const s = summarizeDiets(people);
  const today = formatDay(slovakDay(new Date()));
  const noted: Row[] = people
    .map((p) => ({ ...p, diet: readDiet(p.dietary) }))
    .filter((p) => p.diet.noted)
    .sort((a, b) => sk(a.name, b.name));
  const sections: { id: string; title: string; note: string; rows: Row[] }[] = [
    { id: "alert", title: "Alergie a intolerancie", note: "Prosíme o osobitnú pozornosť pri príprave a podávaní.", rows: noted.filter((r) => r.diet.alert) },
    { id: "vegan", title: "Vegánske menu", note: "", rows: noted.filter((r) => !r.diet.alert && r.diet.menu === "vegan") },
    { id: "vegetarian", title: "Vegetariánske menu", note: "", rows: noted.filter((r) => !r.diet.alert && r.diet.menu === "vegetarian") },
    { id: "rest", title: "Ostatné úpravy", note: "", rows: noted.filter((r) => !r.diet.alert && r.diet.menu === "standard") },
  ].filter((x) => x.rows.length > 0);
  const adjustments = [
    { label: "Alergie a intolerancie", n: s.alert, extra: s.allergens.map((a) => `${ALLERGEN_LABEL[a.id]} ${a.count}`).join(" · "), icon: "warning" as const, strong: true },
    { label: NEED_LABEL.gluten, n: s.needs.gluten, icon: "noGluten" as const },
    { label: NEED_LABEL.lactose, n: s.needs.lactose, icon: "noLactose" as const },
    { label: "Iné požiadavky", n: s.other, icon: "message" as const },
  ];
  let n = 0;

  return (
    <div className="adm-report min-h-svh bg-background pb-16 print:bg-white print:pb-0">
      {/* Outside the admin shell: this bar pads for the notch and the landscape insets itself, and sizes its own taps. */}
      <div className="adm-noprint sticky top-0 z-10 border-b border-border bg-background/95 pt-[env(safe-area-inset-top)] backdrop-blur-sm">
        <div className="mx-auto flex max-w-[210mm] flex-wrap items-center gap-2 py-3 pr-[max(1rem,env(safe-area-inset-right))] pl-[max(1rem,env(safe-area-inset-left))]">
          <Button variant="ghost" size="sm" asChild className="phone:min-h-11">
            <Link href="/admin/zoznam#strava">
              <Icon name="chevron" className="rotate-180" data-icon="inline-start" />
              Späť na hostí
            </Link>
          </Button>
          <p className="order-last w-full text-xs text-muted-foreground sm:order-none sm:ml-auto sm:w-auto">V dialógu tlače vyberte „Uložiť ako PDF“.</p>
          <PrintButton label="Uložiť ako PDF" className="phone:min-h-11" />
        </div>
      </div>

      <article className="adm-sheet mx-auto mt-6 flex max-w-[210mm] flex-col gap-[6mm] bg-card px-[12mm] py-[12mm] text-[9.5pt] leading-snug text-foreground max-sm:mt-0 max-sm:px-4 max-sm:py-6 print:mt-0 print:max-w-none print:p-0">
        <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2 border-b-2 border-foreground pb-[3mm]">
          <div className="flex flex-col gap-1">
            <h1 className="font-heading text-[20pt] leading-none font-semibold tracking-tight">Podklady pre kuchyňu</h1>
            <p className="text-muted-foreground">
              Svadba {site.couple.first} &amp; {site.couple.second} · {site.weekday} {formatDay(site.date)} · Stodola Zlatník
            </p>
          </div>
          <p className="text-right text-muted-foreground tabular-nums">
            Stav k {today}
            <br />
            <span className="font-heading text-[11pt] font-semibold text-foreground">{site.couple.mark}</span>
          </p>
        </header>

        {s.total === 0 ? (
          <p className="text-muted-foreground">Zatiaľ nikto nepotvrdil účasť. Podklady sa naplnia s prvými odpoveďami.</p>
        ) : (
          <>
            <dl className="adm-ink grid grid-cols-3 gap-[3mm] sm:grid-cols-5 print:grid-cols-5">
              {[
                { label: "hostí spolu", value: s.total },
                { label: plural(s.adults, ["dospelý", "dospelí", "dospelých"]), value: s.adults },
                { label: plural(s.kids, ["dieťa", "deti", "detí"]), value: s.kids },
                { label: "s úpravou stravy", value: s.noted },
                { label: "s alergiou alebo intoleranciou", value: s.alert, strong: s.alert > 0 },
              ].map((k) => (
                <div key={k.label} className={cn("flex flex-col gap-1 rounded-[3mm] bg-muted/60 px-[3mm] py-[2.5mm]", k.strong && "bg-declined-soft")}>
                  <dd className="font-heading text-[18pt] leading-none font-semibold tabular-nums lining-nums">{k.value}</dd>
                  <dt className="order-last text-[8pt] leading-tight text-muted-foreground">{k.label}</dt>
                </div>
              ))}
            </dl>

            <div className="grid gap-[6mm] sm:grid-cols-2 print:grid-cols-2">
              <section aria-labelledby="r-menu" className="flex flex-col gap-[2mm]">
                <h2 id="r-menu" className="text-[10pt] font-semibold">
                  Hlavné jedlo · porcie
                </h2>
                <table className="w-full tabular-nums">
                  <thead>
                    <tr className="text-[8pt] text-muted-foreground [&>th]:pb-[1mm] [&>th]:font-medium">
                      <th scope="col" className="text-left">
                        Menu
                      </th>
                      <th scope="col" className="w-[16mm] text-right">
                        Dospelí
                      </th>
                      <th scope="col" className="w-[14mm] text-right">
                        Deti
                      </th>
                      <th scope="col" className="w-[14mm] text-right">
                        Spolu
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {MENUS.map((m) => (
                      <tr key={m} className="border-t border-border [&>*]:py-[1.6mm]">
                        <th scope="row" className="text-left font-medium">
                          <span className="inline-flex items-center gap-[1.5mm]">
                            <span aria-hidden="true" className={cn("adm-ink size-[2.4mm] rounded-full", MENU_FILL[m])} />
                            <Icon name={MENU_ICON[m]} size={14} className="text-muted-foreground" />
                            {MENU_LABEL[m]}
                          </span>
                        </th>
                        <td className="text-right">{s.menu[m].adults}</td>
                        <td className="text-right">{s.menu[m].kids}</td>
                        <td className="text-right font-semibold">{s.menu[m].adults + s.menu[m].kids}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-foreground font-semibold [&>*]:pt-[1.6mm]">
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

              <section aria-labelledby="r-adj" className="flex flex-col gap-[2mm]">
                <h2 id="r-adj" className="text-[10pt] font-semibold">
                  Úpravy k menu · ľudia
                </h2>
                <ul className="flex flex-col">
                  {adjustments.map((a) => (
                    <li key={a.label} className={cn("flex items-start gap-[2mm] border-t border-border py-[1.6mm] first:border-t-0", a.n === 0 && "text-muted-foreground")}>
                      <Icon name={a.icon} size={14} className="mt-px shrink-0" />
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className={cn("font-medium", a.strong && a.n > 0 && "font-semibold")}>{a.label}</span>
                        {a.extra && <span className="text-[8.5pt] text-muted-foreground">{a.extra}</span>}
                      </span>
                      <span className="font-semibold tabular-nums">{a.n}</span>
                    </li>
                  ))}
                </ul>
                <p className="text-[8pt] text-muted-foreground">Jeden človek môže mať viac úprav, preto sa riadky nesčítavajú.</p>
              </section>
            </div>

            <section aria-labelledby="r-list" className="flex flex-col gap-[3mm]">
              <div className="flex items-baseline justify-between gap-4 border-b border-foreground/80 pb-[1.5mm]">
                <h2 id="r-list" className="text-[10pt] font-semibold">
                  Hostia s poznámkou k strave
                </h2>
                <span className="text-[8pt] text-muted-foreground tabular-nums">
                  {noted.length} z {s.total}
                </span>
              </div>
              {noted.length === 0 ? (
                <p className="text-muted-foreground">Nikto neuviedol stravu ani alergiu. Všetci dostanú bežné menu.</p>
              ) : (
                sections.map((sec) => (
                  <div key={sec.id} className="adm-report__group">
                    {/* The section title sits in the table head, so it never ends a page alone and repeats when the section runs on. */}
                    {/* Phones stack each row (name and menu, then the note under them): the A4 columns would leave the note ~70px. Screen only, so paper keeps the table. */}
                    <table className="w-full table-fixed phone:block" aria-labelledby={`r-${sec.id}`}>
                      <colgroup className="phone:hidden">
                        <col className="w-[7mm]" />
                        <col className="w-[44mm]" />
                        <col className="w-[26mm]" />
                        <col />
                      </colgroup>
                      <thead className="phone:block">
                        <tr className="phone:block">
                          <th colSpan={4} className="pt-[2mm] pb-[1mm] text-left font-normal phone:block">
                            <h3 id={`r-${sec.id}`} className={cn("flex items-center gap-[1.5mm] text-[9pt] font-semibold phone:flex-wrap phone:text-sm", sec.id === "alert" && "text-destructive")}>
                              {sec.id === "alert" && <Icon name="warning" size={14} />}
                              {sec.title} <span className="font-normal text-muted-foreground tabular-nums">· {sec.rows.length}</span>
                              {sec.note && <span className="font-normal text-muted-foreground phone:basis-full phone:text-xs">
                                <span className="phone:hidden">· </span>
                                {sec.note}
                              </span>}
                            </h3>
                          </th>
                        </tr>
                        <tr className="sr-only">
                          <th scope="col">Poradie</th>
                          <th scope="col">Meno</th>
                          <th scope="col">Menu</th>
                          <th scope="col">Úpravy a poznámka hosťa</th>
                        </tr>
                      </thead>
                      <tbody className="phone:block">
                        {sec.rows.map((r) => {
                          n++;
                          return (
                            <tr
                              key={`${r.answerId}-${r.name}-${n}`}
                              className={cn(
                                "border-t border-border align-top [&>*]:py-[1.6mm] phone:grid phone:grid-cols-[1.75rem_minmax(0,1fr)_auto] phone:gap-x-2 phone:px-1",
                                r.diet.alert && "adm-ink bg-declined-soft/45",
                              )}
                            >
                              <td className="pl-[1mm] text-muted-foreground tabular-nums">{n}</td>
                              <th scope="row" className="pr-[2mm] text-left font-semibold">
                                {r.name}
                                {r.kid && <span className="ml-[1.5mm] text-[8pt] font-normal text-muted-foreground">dieťa</span>}
                              </th>
                              <td className="pr-[2mm] phone:text-right">{MENU_LABEL[r.diet.menu]}</td>
                              <td className="pr-[1mm] phone:col-[2/-1] phone:pt-0!">
                                <span className="flex flex-col gap-[1mm]">
                                  <DietMarks diet={r.diet} className="adm-ink" />
                                  <span className="whitespace-pre-line [overflow-wrap:anywhere]">„{r.dietary.trim()}“</span>
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                ))
              )}
            </section>

            <footer className="mt-auto border-t border-border pt-[2mm] text-[8pt] leading-relaxed text-muted-foreground">
              Ostatní hostia ({s.total - noted.length}) majú bežné menu bez úprav. Označenia pri menách sú odhad podľa slov v poznámke; rozhoduje text hosťa v úvodzovkách.
            </footer>
          </>
        )}
      </article>
    </div>
  );
}
