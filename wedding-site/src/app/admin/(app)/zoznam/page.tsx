import type { Metadata } from "next";
import Link from "next/link";
import { site } from "@/content";
import { MENU_LABEL, readDiet, type Menu } from "@/lib/diet";
import { formatDay, plural } from "@/components/admin/format";
import { Icon } from "@/components/admin/Icon";
import { Dash, TableCard } from "@/components/admin/DataTable";
import { DietEditor } from "@/components/admin/DietEditor";
import { DietMarks, MENU_ICON } from "@/components/admin/DietMarks";
import { DiningOverview } from "@/components/admin/DiningOverview";
import { ExportMenu } from "@/components/admin/ExportMenu";
import { GuestList } from "@/components/admin/GuestList";
import { Named } from "@/components/admin/Initials";
import type { IconName } from "@/components/admin/Icon";
import { EmptyLine, IconTile, Notice, Page, PageHead, Panel } from "@/components/admin/PageHead";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { loadBoard } from "../../data";

export const metadata: Metadata = { title: "Hostia a kuchyňa" };

const sk = (a: string, b: string) => a.localeCompare(b, "sk");

const MENU_ORDER: Record<Menu, number> = { vegan: 0, vegetarian: 1, standard: 2 };

/**
 * Everyone coming, one row per person (each person once), the kitchen list per
 * person, and the guesthouse interest: for the venue, the caterer and the seating plan.
 */
export default async function PeoplePage() {
  const board = await loadBoard();
  const s = board.summary;
  const people = [...board.guests.people].sort((a, b) => sk(a.household, b.household) || Number(a.kid) - Number(b.kid));
  const kitchen = people
    .map((p) => ({ ...p, diet: readDiet(p.dietary) }))
    .filter((p) => p.diet.noted)
    .sort(
      (a, b) =>
        Number(b.diet.alert) - Number(a.diet.alert) ||
        MENU_ORDER[a.diet.menu] - MENU_ORDER[b.diet.menu] ||
        Number(b.diet.other) - Number(a.diet.other) ||
        sk(a.name, b.name),
    );
  const allergies = kitchen.filter((p) => p.diet.alert).length;
  const stay = board.stay.filter((u) => u.stay !== "no").sort((a, b) => (a.stay === b.stay ? sk(a.label, b.label) : a.stay === "yes" ? -1 : 1));
  const stayYes = stay.filter((u) => u.stay === "yes");
  const withInvites = board.invites.length > 0;
  const versions = Object.fromEntries(board.answers.map((a) => [a.id, a.updatedAt]));

  return (
    <Page className="adm-print">
      <PageHead title="Hostia a kuchyňa" sub={`Stav k ${formatDay(new Date().toISOString().slice(0, 10))} · svadba ${site.dateLabel}`}>
        <ExportMenu />
        <Button asChild className="adm-noprint">
          <Link href="/admin/kuchyna">
            <Icon name="chef" data-icon="inline-start" />
            PDF pre kuchyňu
          </Link>
        </Button>
      </PageHead>

      {s.reviews > 0 && (
        <Notice tone="info">
          {s.reviews} {plural(s.reviews, ["vec čaká", "veci čakajú", "vecí čaká"])} na kontrolu. Každý človek je tu zarátaný iba raz, ale{" "}
          <Link href="/admin/odpovede?filter=kontrola" className="font-semibold underline underline-offset-3">
            pozrite si ich
          </Link>{" "}
          pred odoslaním zoznamu.
        </Notice>
      )}

      <Card className="py-3" role="region" aria-label="Súhrn">
        <CardContent>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3 lg:grid-cols-6">
            {[
              { n: s.guests, icon: "people", label: plural(s.guests, ["hosť", "hostia", "hostí"]) },
              { n: s.adults, icon: "adult", label: plural(s.adults, ["dospelý", "dospelí", "dospelých"]) },
              { n: s.kids, icon: "child", label: plural(s.kids, ["dieťa", "deti", "detí"]) },
              { n: s.diets, icon: "leaf", label: "so stravou alebo alergiou" },
              { n: allergies, icon: "warning", label: "s alergiou alebo intoleranciou" },
              { n: s.stayPeople, icon: "bed", label: "so záujmom o penzión" },
            ].map((f) => (
              <div key={f.label} className="flex items-center gap-3">
                <IconTile name={f.icon as IconName} className="size-9 rounded-[10px]" />
                <div className="flex min-w-0 flex-col">
                  <dt className="order-2 text-xs text-muted-foreground">{f.label}</dt>
                  <dd className="font-heading text-2xl leading-tight font-semibold tabular-nums lining-nums">{f.n}</dd>
                </div>
              </div>
            ))}
          </dl>
        </CardContent>
      </Card>

      <Panel
        id="dining-h"
        anchor="strava"
        className="scroll-mt-4"
        icon="chef"
        title="Prehľad stravovania"
        description="Koľko porcií ktorého jedla a kto potrebuje úpravu. Riadok otvorí zoznam týchto hostí."
      >
        <DiningOverview people={people} />
      </Panel>

      <Panel
        id="people-h"
        anchor="hostia"
        className="scroll-mt-4"
        icon="people"
        title="Všetci hostia"
        description="Každý človek raz. Filtre počítajú skupiny podľa stravy, zoskupenie ukáže veľkosť a potreby každej domácnosti či skupiny."
      >
        <GuestList people={people} withInvites={withInvites} versions={versions} />
      </Panel>

      <Panel
        id="kitchen-h"
        anchor="kuchyna"
        className="adm-break scroll-mt-4"
        icon="cutlery"
        title="Pre kuchyňu"
        description={
          <>
            {s.adults} {plural(s.adults, ["porcia", "porcie", "porcií"])} pre dospelých, {s.kids} {plural(s.kids, ["detská", "detské", "detských"])}
            {kitchen.length > 0 && ` · ${kitchen.length} ${plural(kitchen.length, ["človek", "ľudia", "ľudí"])} s poznámkou`}
            {allergies > 0 && `, z toho ${allergies} s alergiou alebo intoleranciou (sú prví)`}
          </>
        }
      >
        {kitchen.length === 0 ? (
          <CardContent>
            <EmptyLine>Nikto neuviedol stravu ani alergiu.</EmptyLine>
          </CardContent>
        ) : (
          <TableCard flush>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead scope="col">Meno</TableHead>
                <TableHead scope="col">Menu</TableHead>
                <TableHead scope="col">Strava a alergie</TableHead>
                <TableHead scope="col">Domácnosť</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {kitchen.map((p) => (
                <TableRow key={`${p.answerId}-${p.slot}`} className={p.diet.alert ? "bg-declined-soft/30 hover:bg-declined-soft/45" : undefined}>
                  <TableHead scope="row" className="h-auto py-2.5 font-semibold whitespace-normal">
                    <Named name={p.name} tone={p.diet.alert ? "declined" : "neutral"}>
                      <span className="inline-flex flex-wrap items-center gap-1.5">
                        {p.name}
                        {p.kid && <Badge variant="info">dieťa</Badge>}
                      </span>
                    </Named>
                  </TableHead>
                  <TableCell data-label="Menu">
                    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                      <Icon name={MENU_ICON[p.diet.menu]} size={16} className="text-muted-foreground" />
                      {MENU_LABEL[p.diet.menu]}
                    </span>
                  </TableCell>
                  <TableCell data-label="Strava" data-wide="" className="whitespace-normal">
                    <span className="flex items-start gap-2">
                      <span className="flex min-w-0 flex-1 flex-col gap-1">
                        <DietMarks diet={p.diet} />
                        <span className="text-xs/relaxed whitespace-pre-line [overflow-wrap:anywhere]">{p.dietary}</span>
                      </span>
                      <DietEditor answerId={p.answerId} slot={p.slot} version={versions[p.answerId] ?? ""} name={p.name} diet={p.dietary} />
                    </span>
                  </TableCell>
                  <TableCell data-label="Domácnosť" className="whitespace-normal">
                    {p.household}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </TableCard>
        )}
        <CardFooter>
          <p className="text-xs text-muted-foreground">Označenia sú odhad podľa slov v poznámke. Kuchyni ide vždy celý text, najjednoduchšie cez „PDF pre kuchyňu“.</p>
        </CardFooter>
      </Panel>

      <Panel
        id="stay-h"
        anchor="penzion"
        className="scroll-mt-4"
        icon="bed"
        title="Záujem o penzión"
        description={
          <>
            {stayYes.length} {plural(stayYes.length, ["domácnosť", "domácnosti", "domácností"])} so záujmom, spolu {s.stayPeople}{" "}
            {plural(s.stayPeople, ["človek", "ľudia", "ľudí"])}. Nezáväzné, overte si to s hosťami.
          </>
        }
      >
        {stay.length === 0 ? (
          <CardContent>
            <EmptyLine>Zatiaľ nikto neprejavil záujem.</EmptyLine>
          </CardContent>
        ) : (
          <TableCard flush>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead scope="col">Domácnosť</TableHead>
                <TableHead scope="col">Záujem</TableHead>
                <TableHead scope="col" className="text-right">
                  Ľudí
                </TableHead>
                <TableHead scope="col">Mená</TableHead>
                {withInvites && <TableHead scope="col">Kontakt</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {stay.map((u) => (
                <TableRow key={u.key}>
                  <TableHead scope="row" className="h-auto py-2.5 font-semibold whitespace-normal">
                    <Named name={u.label} tone={u.stay === "yes" ? "coming" : "waiting"}>
                      <Link href={`/admin/odpovede?id=${u.answerId}`} className="hover:underline">
                        {u.label}
                      </Link>
                    </Named>
                  </TableHead>
                  <TableCell data-label="Záujem">
                    {u.stay === "yes" ? <Badge variant="coming">Áno</Badge> : <Badge variant="waiting">Neodpovedali</Badge>}
                  </TableCell>
                  <TableCell className="text-right tabular-nums" data-label="Ľudí">
                    {u.people}
                  </TableCell>
                  <TableCell data-label="Mená" data-wide="" className="whitespace-normal">
                    {u.names.join(", ")}
                  </TableCell>
                  {withInvites && (
                    <TableCell data-label="Kontakt" data-empty={!u.contact || undefined}>
                      {u.contact || <Dash />}
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </TableCard>
        )}
      </Panel>
    </Page>
  );
}
