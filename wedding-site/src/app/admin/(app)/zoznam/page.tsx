import type { Metadata } from "next";
import Link from "next/link";
import { site } from "@/content";
import { looksLikeAllergy, SIDES } from "@/lib/records";
import { formatDay, plural } from "@/components/admin/format";
import { Icon } from "@/components/admin/Icon";
import { Dash, TableCard } from "@/components/admin/DataTable";
import { Named } from "@/components/admin/Initials";
import type { IconName } from "@/components/admin/Icon";
import { EmptyLine, IconTile, Notice, Page, PageHead, Panel } from "@/components/admin/PageHead";
import { PrintButton } from "@/components/admin/PrintButton";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { loadBoard } from "../../data";

export const metadata: Metadata = { title: "Hostia a kuchyňa" };

const sk = (a: string, b: string) => a.localeCompare(b, "sk");

function Csv({ href }: { href: string }) {
  return (
    <Button variant="outline" size="sm" asChild className="adm-noprint">
      <a href={href} download>
        <Icon name="download" data-icon="inline-start" />
        CSV
      </a>
    </Button>
  );
}
const Kid = () => <Badge variant="info">dieťa</Badge>;
const Allergen = () => <Badge variant="declined">alergén</Badge>;

/**
 * Everyone coming, one row per person (each person once), the kitchen list per
 * person, and the guesthouse interest: for the venue, the caterer and the seating plan.
 */
export default async function PeoplePage() {
  const board = await loadBoard();
  const s = board.summary;
  const people = [...board.guests.people].sort((a, b) => sk(a.household, b.household) || Number(a.kid) - Number(b.kid));
  const kitchen = people
    .filter((p) => p.dietary.trim() !== "")
    .map((p) => ({ ...p, allergy: looksLikeAllergy(p.dietary) }))
    .sort((a, b) => Number(b.allergy) - Number(a.allergy) || sk(a.name, b.name));
  const allergies = kitchen.filter((p) => p.allergy).length;
  const stay = board.stay.filter((u) => u.stay !== "no").sort((a, b) => (a.stay === b.stay ? sk(a.label, b.label) : a.stay === "yes" ? -1 : 1));
  const stayYes = stay.filter((u) => u.stay === "yes");
  const withInvites = board.invites.length > 0;

  return (
    <Page className="adm-print">
      <PageHead title="Hostia a kuchyňa" sub={`Stav k ${formatDay(new Date().toISOString().slice(0, 10))} · svadba ${site.dateLabel}`}>
        <PrintButton />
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
          <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3 lg:grid-cols-5">
            {[
              { n: s.guests, icon: "people", label: plural(s.guests, ["hosť", "hostia", "hostí"]) },
              { n: s.adults, icon: "adult", label: plural(s.adults, ["dospelý", "dospelí", "dospelých"]) },
              { n: s.kids, icon: "child", label: plural(s.kids, ["dieťa", "deti", "detí"]) },
              { n: s.diets, icon: "leaf", label: "so stravou alebo alergiou" },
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
        id="people-h"
        icon="people"
        title="Všetci hostia"
        description="Zoradení podľa domácnosti, deti na konci každej"
        action={<Csv href="/admin/export/hostia" />}
      >
        {people.length === 0 ? (
          <CardContent>
            <EmptyLine>Zatiaľ nikto nepotvrdil účasť.</EmptyLine>
          </CardContent>
        ) : (
          <TableCard flush>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead scope="col" className="w-10 text-right text-muted-foreground">
                  #
                </TableHead>
                <TableHead scope="col">Meno</TableHead>
                <TableHead scope="col">Domácnosť</TableHead>
                <TableHead scope="col">Strava a alergie</TableHead>
                {withInvites && <TableHead scope="col">Strana</TableHead>}
                {withInvites && <TableHead scope="col">Skupina</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {people.map((p, i) => (
                <TableRow key={`${p.answerId}-${p.name}-${i}`}>
                  <TableCell className="text-right text-muted-foreground tabular-nums">{i + 1}</TableCell>
                  <TableHead scope="row" className="h-auto py-2.5 font-semibold whitespace-normal">
                    <Named name={p.name}>
                      <span className="inline-flex flex-wrap items-center gap-1.5">
                        {p.name}
                        {p.kid && <Kid />}
                      </span>
                    </Named>
                  </TableHead>
                  <TableCell data-label="Domácnosť" className="whitespace-normal">
                    {p.household}
                  </TableCell>
                  <TableCell data-label="Strava" data-wide="" data-empty={!p.dietary || undefined} className="whitespace-pre-line">
                    {p.dietary ? (
                      <span className="inline-flex flex-wrap items-center gap-1.5 [overflow-wrap:anywhere]">
                        {looksLikeAllergy(p.dietary) && <Allergen />}
                        {p.dietary}
                      </span>
                    ) : (
                      <Dash />
                    )}
                  </TableCell>
                  {withInvites && (
                    <TableCell data-label="Strana" data-empty={!p.side || undefined}>
                      {p.side ? SIDES[p.side] : <Dash />}
                    </TableCell>
                  )}
                  {withInvites && (
                    <TableCell data-label="Skupina" data-empty={!p.group || undefined}>
                      {p.group || <Dash />}
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </TableCard>
        )}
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
            {allergies > 0 && `, z toho ${allergies} s možným alergénom (sú prví)`}
          </>
        }
        action={<Csv href="/admin/export/kuchyna" />}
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
                <TableHead scope="col">Strava a alergie</TableHead>
                <TableHead scope="col">Domácnosť</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {kitchen.map((p, i) => (
                <TableRow key={`${p.answerId}-${i}`} className={p.allergy ? "bg-declined-soft/35 hover:bg-declined-soft/50" : undefined}>
                  <TableHead scope="row" className="h-auto py-2.5 font-semibold whitespace-normal">
                    <Named name={p.name} tone={p.allergy ? "declined" : "neutral"}>
                      <span className="inline-flex flex-wrap items-center gap-1.5">
                        {p.name}
                        {p.kid && <Kid />}
                      </span>
                    </Named>
                  </TableHead>
                  <TableCell data-label="Strava" data-wide="" className="whitespace-pre-line">
                    <span className="inline-flex flex-wrap items-center gap-1.5 [overflow-wrap:anywhere]">
                      {p.allergy && <Allergen />}
                      {p.dietary}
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
          <p className="text-xs text-muted-foreground">„Alergén“ je odhad podľa slov v poznámke. Kuchyni pošlite celý text.</p>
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
        action={<Csv href="/admin/export/penzion" />}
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
