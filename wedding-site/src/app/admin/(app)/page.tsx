import Link from "next/link";
import { site } from "@/content";
import { readContent } from "@/lib/content";
import { daysUntil, looksLikeAllergy, repliesByDay } from "@/lib/records";
import { formatDay, plural, ago } from "@/components/admin/format";
import { Icon } from "@/components/admin/Icon";
import { EmptyLine, Notice, Page, PageHead, Panel, PanelLink } from "@/components/admin/PageHead";
import { RepliesChart } from "@/components/admin/RepliesChart";
import { SignOutEverywhere } from "@/components/admin/SignOutEverywhere";
import { SidesChart } from "@/components/admin/SidesChart";
import { describeReview, FLAG } from "@/components/admin/review";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";
import { loadBoard } from "../data";

/** One headline number with its label and a line of context. */
function Stat({
  label,
  value,
  meta,
  lead,
  children,
}: {
  label: string;
  value: React.ReactNode;
  meta?: React.ReactNode;
  lead?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <Card className={cn("gap-2", lead && "bg-coming-soft ring-0")}>
      <CardHeader>
        <CardDescription className={cn("font-medium", lead && "text-foreground")}>{label}</CardDescription>
        <CardTitle className="font-heading text-4xl leading-none font-semibold tracking-tight tabular-nums lining-nums">{value}</CardTitle>
      </CardHeader>
      {(meta || children) && (
        <CardContent
          className={cn(
            "text-xs/relaxed text-muted-foreground [&_a]:font-medium [&_a]:text-foreground [&_a]:underline [&_a]:underline-offset-3",
            lead && "text-foreground",
          )}
        >
          {children}
          {meta}
        </CardContent>
      )}
    </Card>
  );
}

/** A short list inside a card: rows split by hairlines. */
function Rows({ children }: { children: React.ReactNode }) {
  return <ul className="flex flex-col divide-y divide-border">{children}</ul>;
}
function Row({ lead, title, meta }: { lead: React.ReactNode; title: React.ReactNode; meta?: React.ReactNode }) {
  return (
    <li className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-0.5 py-2 first:pt-0 last:pb-0">
      {lead}
      <span className="truncate text-xs font-semibold [&_a]:hover:underline">{title}</span>
      {meta && <span className="col-start-2 truncate text-xs text-muted-foreground">{meta}</span>}
    </li>
  );
}
function More({ n }: { n: number }) {
  return n > 0 ? <p className="pt-2 text-xs text-muted-foreground">a ďalších {n}</p> : null;
}
/**
 * Big numbers in tinted tiles, two per row at every width (an odd last tile
 * spans the row). Tiles share their label/number/note rows with the
 * neighbour (subgrid), so the numbers line up even when a label wraps.
 */
function Facts({ items }: { items: { label: string; value: React.ReactNode; note?: React.ReactNode }[] }) {
  return (
    <dl className="grid grid-cols-2 gap-2 [&>:last-child:nth-child(odd)]:col-span-2">
      {items.map((f) => (
        <div key={f.label} className="row-span-3 grid grid-rows-subgrid gap-y-0.5 rounded-md bg-waiting-soft/70 px-3 py-2.5">
          <dt className="text-xs text-muted-foreground">{f.label}</dt>
          <dd className="font-heading text-2xl leading-tight font-semibold tabular-nums lining-nums">{f.value}</dd>
          {f.note && <dd className="text-xs font-medium text-muted-foreground">{f.note}</dd>}
        </div>
      ))}
    </dl>
  );
}

/** The couple's first screen: where the replies stand, what is still missing, what changed lately. */
export default async function OverviewPage() {
  const board = await loadBoard();
  const { content } = await readContent();
  const s = board.summary;
  const deadline = content.details.deadline;
  const left = deadline ? daysUntil(deadline) : null;
  const replyRate = s.invitedHouseholds ? Math.round(((s.invitedHouseholds - s.waitingHouseholds) / s.invitedHouseholds) * 100) : null;
  const g = board.guests;
  const waiting = board.invites.filter((i) => g.invites[i.id]?.status === "waiting");
  const answerById = new Map(board.answers.map((a) => [a.id, a]));
  const inviteById = new Map(board.invites.map((i) => [i.id, i]));
  const reviews = g.reviews.map((r) => ({ kind: r.kind, ...describeReview(r, answerById, inviteById) }));
  const allergies = g.people.filter((p) => p.dietary && looksLikeAllergy(p.dietary)).length;
  const staying = board.stay.filter((u) => u.stay === "yes").sort((a, b) => b.people - a.people || a.label.localeCompare(b.label, "sk"));

  const gaps = [
    ...(deadline ? [] : [{ href: "/admin/obsah/udaje", text: "Termín na odpovede nie je nastavený" }]),
    ...(content.details.churchTime ? [] : [{ href: "/admin/obsah/udaje", text: "Čas obradu na paneli Sobáš" }]),
    ...content.programme.filter((e) => !e.time && !e.relativeTime).map((e) => ({ href: "/admin/obsah/program", text: `Čas v programe: ${e.title}` })),
    ...content.faq.filter((q) => !q.answer).map((q) => ({ href: "/admin/obsah/otazky", text: `Odpoveď: ${q.question}` })),
  ];

  return (
    <Page>
      <PageHead
        title="Prehľad"
        sub={`${site.weekday[0].toUpperCase()}${site.weekday.slice(1)} ${formatDay(site.date)} · ${board.answers.length} ${plural(board.answers.length, ["odpoveď", "odpovede", "odpovedí"])}`}
      >
        <Button asChild>
          <Link href="/admin/odpovede?nova=1">
            <Icon name="plus" data-icon="inline-start" />
            Pridať odpoveď
          </Link>
        </Button>
      </PageHead>

      {board.db !== "ok" && (
        <Notice>
          <strong>{board.db === "not_configured" ? "Databáza nie je pripojená." : "Databáza neodpovedá."}</strong>{" "}
          {board.db === "not_configured"
            ? "Nastavte TURSO_DATABASE_URL a TURSO_AUTH_TOKEN podľa README. Odpovede sa zatiaľ neukladajú."
            : "Údaje sa nepodarilo načítať. Skúste obnoviť stránku."}
        </Notice>
      )}

      <section className="grid grid-cols-2 gap-3 xl:grid-cols-4" aria-label="Súhrn">
        <Stat
          lead
          label="Prídu"
          value={s.guests}
          meta={`${s.adults} ${plural(s.adults, ["dospelý", "dospelí", "dospelých"])} · ${s.kids} ${plural(s.kids, ["dieťa", "deti", "detí"])}`}
        />
        <Stat
          label="Odpovedalo"
          value={
            s.invitedHouseholds ? (
              <>
                {s.invitedHouseholds - s.waitingHouseholds}
                <span className="text-xl font-normal tracking-normal text-muted-foreground"> z {s.invitedHouseholds}</span>
              </>
            ) : (
              s.answers
            )
          }
        >
          {replyRate !== null ? (
            <Progress
              value={replyRate}
              aria-label={`${replyRate} % pozvaných odpovedalo`}
              className="mt-1 h-1.5 [&>[data-slot=progress-indicator]]:bg-coming"
            />
          ) : (
            <p>
              <Link href="/admin/pozvani">Pridajte zoznam pozvaných</Link> a uvidíte, kto chýba
            </p>
          )}
        </Stat>
        <Stat
          label="Čakáme na"
          value={s.waitingHouseholds}
          meta={
            s.waitingHouseholds ? (
              <Link href="/admin/pozvani?stav=caka">
                {s.waitingPeople} {plural(s.waitingPeople, ["človek", "ľudia", "ľudí"])} bez odpovede
              </Link>
            ) : (
              "domácností"
            )
          }
        />
        {deadline && left !== null ? (
          <Stat
            label="Termín odpovedí"
            value={left >= 0 ? left : "Po"}
            meta={left >= 0 ? `${plural(left, ["deň", "dni", "dní"])} do ${formatDay(deadline)}` : `termíne ${formatDay(deadline)}`}
          />
        ) : (
          <Stat
            label="Termín odpovedí"
            value={<span className="text-muted-foreground">—</span>}
            meta={<Link href="/admin/obsah/udaje">Nastaviť termín</Link>}
          />
        )}
      </section>

      {reviews.length > 0 && (
        <Panel
          id="review-h"
          className="bg-review-soft/45"
          title={
            <>
              Na kontrolu <Badge className="tabular-nums">{reviews.length}</Badge>
            </>
          }
          description="Veci, ktoré čísla samé nevyriešia. Počty vyššie už rátajú každého človeka iba raz."
          action={<PanelLink href="/admin/odpovede?filter=kontrola">Všetky</PanelLink>}
        >
          <CardContent>
            <ul className="flex flex-col gap-1">
              {reviews.slice(0, 6).map((r) => (
                <li key={r.key}>
                  <Link
                    href={r.href}
                    className="grid min-h-11 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 rounded-md px-2.5 py-2 transition-colors hover:bg-card md:grid-cols-[9.5rem_minmax(0,12rem)_minmax(0,1fr)_auto]"
                  >
                    <Badge variant="review" className="bg-review-soft">
                      {FLAG[r.kind]}
                    </Badge>
                    <span className="truncate text-xs font-semibold max-md:col-start-1">{r.title}</span>
                    <span className="text-xs text-muted-foreground max-md:col-start-1">{r.detail}</span>
                    <Icon name="chevron" className="size-4 text-muted-foreground max-md:col-start-2 max-md:row-span-3 max-md:row-start-1" />
                  </Link>
                </li>
              ))}
            </ul>
            <More n={reviews.length - 6} />
          </CardContent>
        </Panel>
      )}

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        <Panel id="chart-h" className="md:col-span-2" title="Potvrdení hostia v čase" description="Súčet ľudí z odpovedí „áno“ podľa dňa odoslania">
          <CardContent>
            <RepliesChart days={repliesByDay(board.answers, new Date(), g.counted)} invited={s.invitedPeople} deadline={deadline} />
          </CardContent>
        </Panel>

        <Panel id="sides-h" title="Podľa strany" description="Ľudia, nie domácnosti">
          <CardContent>
            {s.invitedPeople + s.guests === 0 ? <EmptyLine>Zatiaľ nie sú pozvaní ani odpovede.</EmptyLine> : <SidesChart sides={s.sides} />}
          </CardContent>
        </Panel>

        <Panel id="recent-h" title="Posledné odpovede" action={<PanelLink href="/admin/odpovede">Všetky</PanelLink>}>
          <CardContent>
            {board.answers.length === 0 ? (
              <EmptyLine>Keď hostia odpovedia cez formulár, objavia sa tu.</EmptyLine>
            ) : (
              <Rows>
                {board.answers.slice(0, 6).map((a) => (
                  <Row
                    key={a.id}
                    lead={<Badge variant={a.attending ? "coming" : "declined"}>{a.attending ? "Áno" : "Nie"}</Badge>}
                    title={<Link href={`/admin/odpovede?id=${a.id}`}>{a.name}</Link>}
                    meta={`${a.attending ? `${a.guests} ${plural(a.guests, ["osoba", "osoby", "osôb"])}` : "nepríde"} · ${ago(a.submittedAt)}`}
                  />
                ))}
              </Rows>
            )}
          </CardContent>
        </Panel>

        <Panel
          id="waiting-h"
          title="Ešte neodpovedali"
          action={waiting.length > 0 ? <PanelLink href="/admin/pozvani?stav=caka">Pripomenúť</PanelLink> : undefined}
        >
          <CardContent>
            {board.invites.length === 0 ? (
              <EmptyLine>
                <Link href="/admin/pozvani" className="font-medium text-foreground underline underline-offset-3">
                  Pridajte pozvaných
                </Link>
                , aby ste videli, kto ešte neodpovedal.
              </EmptyLine>
            ) : waiting.length === 0 ? (
              <EmptyLine>Odpovedali všetci pozvaní.</EmptyLine>
            ) : (
              <>
                <Rows>
                  {waiting.slice(0, 6).map((i) => (
                    <Row
                      key={i.id}
                      lead={<Badge variant="waiting">Čaká</Badge>}
                      title={i.household}
                      meta={`${i.expected} ${plural(i.expected, ["osoba", "osoby", "osôb"])}${i.remindedAt ? ` · pripomenuté ${ago(i.remindedAt)}` : ""}`}
                    />
                  ))}
                </Rows>
                <More n={waiting.length - 6} />
              </>
            )}
          </CardContent>
        </Panel>

        <Panel id="gaps-h" title="Na doplnenie na webe" action={<PanelLink href="/admin/obsah">Obsah webu</PanelLink>}>
          <CardContent>
            {gaps.length === 0 ? (
              <EmptyLine>Všetko podstatné je vyplnené.</EmptyLine>
            ) : (
              <>
                <ul className="flex flex-col">
                  {gaps.slice(0, 8).map((g) => (
                    <li key={g.text}>
                      <Link href={g.href} className="flex min-h-8 items-center gap-2.5 py-1 text-xs hover:underline">
                        <span aria-hidden="true" className="size-3.5 shrink-0 rounded-sm border-[1.5px] border-input" />
                        {g.text}
                      </Link>
                    </li>
                  ))}
                </ul>
                <More n={gaps.length - 8} />
              </>
            )}
          </CardContent>
        </Panel>

        <Panel id="kitchen-h" title="Pre kuchyňu" action={<PanelLink href="/admin/zoznam#kuchyna">Zoznam</PanelLink>}>
          <CardContent>
            <Facts
              items={[
                { label: "Porcie pre dospelých", value: s.adults },
                { label: "Detské porcie", value: s.kids },
                {
                  label: "So stravou alebo alergiou",
                  value: s.diets,
                  note: allergies > 0 ? `z toho ${allergies} s možným alergénom` : undefined,
                },
              ]}
            />
          </CardContent>
        </Panel>

        <Panel id="stay-h" title="Záujem o penzión" action={<PanelLink href="/admin/zoznam#penzion">Zoznam</PanelLink>}>
          <CardContent className="flex flex-col gap-3">
            <Facts
              items={[
                { label: "Domácnosti so záujmom", value: s.stayHouseholds },
                { label: "Ľudí v nich spolu", value: s.stayPeople },
              ]}
            />
            {staying.length > 0 && (
              <>
                <Rows>
                  {staying.slice(0, 4).map((u) => (
                    <Row
                      key={u.key}
                      lead={
                        <span className="grid size-7 place-items-center rounded-full bg-coming-soft text-xs font-semibold tabular-nums">
                          {u.people}
                        </span>
                      }
                      title={<Link href={`/admin/odpovede?id=${u.answerId}`}>{u.label}</Link>}
                      meta={u.names.join(", ")}
                    />
                  ))}
                </Rows>
                <More n={staying.length - 4} />
              </>
            )}
          </CardContent>
          <CardFooter>
            <p className="text-xs text-muted-foreground">Nezáväzný záujem z odpovedí. Presný počet si overte priamo s hosťami.</p>
          </CardFooter>
        </Panel>
      </div>

      <Separator className="my-2" />
      <section className="flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground" aria-label="Prihlásené zariadenia">
        <p>Stratený telefón alebo prihlásenie na cudzom počítači? Odhláste všetky zariadenia okrem tohto.</p>
        <SignOutEverywhere />
      </section>
    </Page>
  );
}
