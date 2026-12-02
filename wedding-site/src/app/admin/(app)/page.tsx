import Link from "next/link";
import { site } from "@/content";
import { readContent } from "@/lib/content";
import { daysUntil, invitedPlaces, looksLikeAllergy, repliesByDay } from "@/lib/records";
import { PLACE_LABEL, PLACES, resolveLodging, summarizeLodging } from "@/lib/lodging";
import { PLACE_FILL } from "@/components/admin/LodgingOverview";
import { formatDay, plural, ago, things } from "@/components/admin/format";
import { Icon, type IconName } from "@/components/admin/Icon";
import { Initials } from "@/components/admin/Initials";
import { EmptyLine, IconTile, Notice, Page, PageHead, Panel, PanelLink } from "@/components/admin/PageHead";
import { RepliesChart } from "@/components/admin/RepliesChart";
import { SignOutEverywhere } from "@/components/admin/SignOutEverywhere";
import { SidesChart } from "@/components/admin/SidesChart";
import { HouseholdsChart } from "@/components/admin/HouseholdsChart";
import { describeReview, FLAG } from "@/components/admin/review";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { cn } from "cn";
import { loadBoard, loadLodging } from "../data";

/** One headline number with its label and a line of context. */
function Stat({
  label,
  icon,
  value,
  meta,
  lead,
  className,
  tileClassName,
  children,
}: {
  label: string;
  icon: IconName;
  value: React.ReactNode;
  meta?: React.ReactNode;
  lead?: boolean;
  className?: string;
  tileClassName?: string;
  children?: React.ReactNode;
}) {
  return (
    // A link in the card's text stretches over the whole card: on a phone the card is the
    // natural thing to tap, and the underlined words alone are a 19px target.
    <Card
      className={cn(
        "relative gap-3 has-[a]:transition-transform has-[a]:duration-150 has-[a]:active:scale-[0.985] motion-reduce:has-[a]:active:scale-100",
        lead && "bg-sidebar text-sidebar-accent-foreground ring-0",
        className,
      )}
    >
      <CardHeader>
        <CardDescription className={cn("text-[0.8125rem] font-medium", lead && "text-sidebar-foreground")}>{label}</CardDescription>
        <CardTitle className="font-heading text-[2.5rem] leading-none font-semibold tracking-tight tabular-nums lining-nums md:text-5xl">{value}</CardTitle>
        <CardAction>
          <IconTile name={icon} className={cn("size-8 rounded-[10px]", lead && "bg-sidebar-accent text-sidebar-ring", tileClassName)} />
        </CardAction>
      </CardHeader>
      {(meta || children) && (
        <CardContent
          className={cn(
            "mt-auto text-xs/relaxed text-muted-foreground [&_a]:font-medium [&_a]:after:absolute [&_a]:after:inset-0 [&_a]:after:rounded-xl [&_a]:after:content-[''] [&_a]:text-foreground [&_a]:underline [&_a]:decoration-foreground/30 [&_a]:underline-offset-3 [&_a]:transition-colors [&_a:hover]:decoration-foreground",
            lead && "text-sidebar-foreground",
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
  return <ul className="adm-rise -mx-2 flex flex-col">{children}</ul>;
}
/** One list line: a round lead, a title with a line of detail, and something small on the right. The whole line is the link. */
function Row({ lead, title, meta, end, href }: { lead: React.ReactNode; title: React.ReactNode; meta?: React.ReactNode; end?: React.ReactNode; href?: string }) {
  const body = (
    <>
      {lead}
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="truncate text-[0.8125rem] font-semibold">{title}</span>
        {meta && <span className="truncate text-xs text-muted-foreground">{meta}</span>}
      </span>
      {end}
    </>
  );
  const cls = "grid min-h-12 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 rounded-lg px-2 py-1.5";
  return (
    <li>
      {href ? (
        <Link href={href} className={cn(cls, "adm-press transition-colors duration-150 hover:bg-accent")}>
          {body}
        </Link>
      ) : (
        <div className={cls}>{body}</div>
      )}
    </li>
  );
}

function More({ n }: { n: number }) {
  return n > 0 ? <p className="pt-2 pl-0.5 text-xs text-muted-foreground">a ďalších {n}</p> : null;
}
/**
 * Big numbers in tinted tiles, two per row at every width (an odd last tile
 * spans the row). Tiles share their label/number/note rows with the
 * neighbour (subgrid), so the numbers line up even when a label wraps.
 */
function Facts({ items }: { items: { label: string; icon: IconName; value: React.ReactNode; note?: React.ReactNode }[] }) {
  return (
    <dl className="grid grid-cols-2 gap-2 [&>:last-child:nth-child(odd)]:col-span-2">
      {items.map((f) => (
        <div key={f.label} className="row-span-3 grid grid-rows-subgrid gap-y-0.5 rounded-lg bg-muted/70 px-3.5 py-3">
          <dt className="flex items-start gap-1.5 text-xs text-muted-foreground">
            <Icon name={f.icon} size={16} className="shrink-0 text-foreground/55" />
            {f.label}
          </dt>
          <dd className="font-heading text-3xl leading-tight font-semibold tabular-nums lining-nums">{f.value}</dd>
          {f.note && <dd className="text-xs font-medium text-muted-foreground">{f.note}</dd>}
        </div>
      ))}
    </dl>
  );
}

/** The couple's first screen: where the replies stand, what is still missing, what changed lately. */
export default async function OverviewPage() {
  // Independent reads, so they run side by side instead of one after another.
  const [board, { content }, stored] = await Promise.all([loadBoard(), readContent(), loadLodging()]);
  const s = board.summary;
  const deadline = content.details.deadline;
  const left = deadline ? daysUntil(deadline) : null;
  const replyRate = s.invitedHouseholds ? Math.round(((s.invitedHouseholds - s.waitingHouseholds) / s.invitedHouseholds) * 100) : null;
  const g = board.guests;
  const waiting = board.invites.filter((i) => !i.potential && g.invites[i.id]?.status === "waiting");
  const answerById = new Map(board.answers.map((a) => [a.id, a]));
  const inviteById = new Map(board.invites.map((i) => [i.id, i]));
  const reviews = g.reviews.map((r) => ({ kind: r.kind, ...describeReview(r, answerById, inviteById) }));
  const allergies = g.people.filter((p) => p.dietary && looksLikeAllergy(p.dietary)).length;
  const lodging = summarizeLodging(resolveLodging(g.people, board.answers, stored.ok ? stored.data : [], board.invites).staying);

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
            ? "Nastavte SUPABASE_DATABASE_URL podľa README. Odpovede sa zatiaľ neukladajú."
            : "Údaje sa nepodarilo načítať. Skúste obnoviť stránku."}
        </Notice>
      )}

      <section className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4 2xl:grid-cols-6" aria-label="Súhrn">
        <Stat
          lead
          label="Prídu"
          icon="people"
          value={
            <>
              {s.guests}
              {s.invitedPeople > 0 && <span className="text-xl font-normal tracking-normal text-sidebar-foreground"> z {s.invitedPeople}</span>}
            </>
          }
        >
          {s.guests > 0 && (
            <span aria-hidden="true" className="mb-2 flex h-1.5 gap-0.5 overflow-hidden rounded-full bg-sidebar-accent">
              <span className="rounded-full bg-sidebar-primary" style={{ flexGrow: s.adults }} />
              {s.kids > 0 && <span className="rounded-full bg-sidebar-ring" style={{ flexGrow: s.kids }} />}
              {s.invitedPeople > s.guests && <span style={{ flexGrow: s.invitedPeople - s.guests }} />}
            </span>
          )}
          <p className="flex flex-wrap gap-x-3">
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className="size-2 rounded-full bg-sidebar-primary" />
              {s.adults} {plural(s.adults, ["dospelý", "dospelí", "dospelých"])}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className="size-2 rounded-full bg-sidebar-ring" />
              {s.kids} {plural(s.kids, ["dieťa", "deti", "detí"])}
            </span>
          </p>
        </Stat>
        <Stat
          label="Odpovedalo"
          icon="checkCircle"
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
            <>
              <Progress
                value={replyRate}
                aria-label={`${replyRate} % pozvaných odpovedalo`}
                className="mb-2 h-1.5 [&>[data-slot=progress-indicator]]:bg-coming [&>[data-slot=progress-indicator]]:transition-transform [&>[data-slot=progress-indicator]]:duration-700"
              />
              <p>{replyRate} % domácností</p>
            </>
          ) : (
            <p>
              <Link href="/admin/pozvani">Pridajte zoznam pozvaných</Link> a uvidíte, kto chýba
            </p>
          )}
        </Stat>
        <Stat
          label="Čakáme na"
          icon="clock"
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
            icon="calendar"
            value={left >= 0 ? left : "Po"}
            meta={left >= 0 ? `${plural(left, ["deň", "dni", "dní"])} do ${formatDay(deadline)}` : `termíne ${formatDay(deadline)}`}
          />
        ) : (
          <Stat
            label="Termín odpovedí"
            icon="calendar"
            value={<span className="text-muted-foreground">—</span>}
            meta={<Link href="/admin/obsah/udaje">Nastaviť termín</Link>}
          />
        )}
        <Stat
          label="Potenciálni"
          icon="userQuestion"
          value={s.potentialPeople}
          className="bg-potential-soft ring-potential/35"
          tileClassName="bg-card/70 text-potential"
          meta={<span className="text-foreground/75">„Možno“ na aktívnych pozvánkach</span>}
        />
        <Stat
          label="Zatiaľ nepozvaní"
          icon="mailAdd"
          value={s.uninvitedPeople}
          className="bg-muted/60 ring-0"
          tileClassName="bg-card/70 text-muted-foreground"
          meta={
            s.uninvitedPeople > 0 ? (
              <Link href="/admin/pozvani#uninvited-h">
                {s.uninvitedHouseholds} {plural(s.uninvitedHouseholds, ["pozvánka", "pozvánky", "pozvánok"])}
              </Link>
            ) : (
              <span className="text-foreground/75">Nerátajú sa</span>
            )
          }
        />
      </section>

      {reviews.length > 0 && (
        <Panel
          id="review-h"
          icon="warning"
          className="bg-review-soft/45"
          title={
            <>
              Na kontrolu <Badge className="tabular-nums">{things(reviews.length)}</Badge>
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

      <div className="grid gap-3 md:grid-cols-2 md:gap-4 xl:grid-cols-3">
        <Panel id="chart-h" icon="trend" className="md:col-span-2" title="Priebeh odpovedí" description="Podľa dňa odoslania; hostia sú ľudia z odpovedí „áno“">
          <CardContent>
            <RepliesChart days={repliesByDay(board.answers, new Date(), g.counted, 14)} invited={s.invitedPeople} deadline={deadline} />
          </CardContent>
        </Panel>

        <Panel
          id="households-h"
          icon="pie"
          title="Pozvánky"
          description="Domácnosti podľa odpovede"
          action={s.waitingHouseholds > 0 ? <PanelLink href="/admin/pozvani?stav=caka">Čakajúce</PanelLink> : undefined}
        >
          <CardContent className="flex flex-1 flex-col justify-center">
            {s.invitedHouseholds === 0 ? (
              <EmptyLine>
                <Link href="/admin/pozvani" className="font-medium text-foreground underline underline-offset-3">
                  Pridajte pozvaných
                </Link>
                {" "}a uvidíte, koľko domácností už odpovedalo.
              </EmptyLine>
            ) : (
              <HouseholdsChart status={s.inviteStatus} />
            )}
            {s.unlinked > 0 && (
              <p className="mt-4 text-xs text-muted-foreground">
                {s.unlinked} {plural(s.unlinked, ["odpoveď nie je priradená", "odpovede nie sú priradené", "odpovedí nie je priradených"])} k pozvánke.
              </p>
            )}
          </CardContent>
        </Panel>

        <Panel id="sides-h" icon="bars" title="Rozdelenie hostí" description="Ľudia, nie domácnosti">
          <CardContent>
            {s.invitedPeople + s.guests === 0 ? <EmptyLine>Zatiaľ nie sú pozvaní ani odpovede.</EmptyLine> : <SidesChart sides={s.sides} groups={s.groups} />}
          </CardContent>
        </Panel>

        <Panel id="recent-h" icon="answers" title="Posledné odpovede" action={<PanelLink href="/admin/odpovede">Všetky</PanelLink>}>
          <CardContent>
            {board.answers.length === 0 ? (
              <EmptyLine>Keď hostia odpovedia cez formulár, objavia sa tu.</EmptyLine>
            ) : (
              <Rows>
                {board.answers.slice(0, 6).map((a) => (
                  <Row
                    key={a.id}
                    href={`/admin/odpovede?id=${a.id}`}
                    lead={<Initials name={a.name} tone={a.attending ? "coming" : "declined"} />}
                    title={a.name}
                    meta={`${a.attending ? `${a.guests} ${plural(a.guests, ["osoba", "osoby", "osôb"])}` : "nepríde"} · ${ago(a.submittedAt)}`}
                    end={<Badge variant={a.attending ? "coming" : "declined"}>{a.attending ? "Áno" : "Nie"}</Badge>}
                  />
                ))}
              </Rows>
            )}
          </CardContent>
        </Panel>

        <Panel
          id="waiting-h"
          icon="clock"
          title="Ešte neodpovedali"
          action={waiting.length > 0 ? <PanelLink href="/admin/pozvani?stav=caka">Pripomenúť</PanelLink> : undefined}
        >
          <CardContent>
            {s.invitedHouseholds === 0 ? (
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
                      lead={<Initials name={i.household} />}
                      title={i.household}
                      meta={i.remindedAt ? `pripomenuté ${ago(i.remindedAt)}` : i.members.length ? i.members.join(", ") : "ešte nepripomenuté"}
                      end={
                        <span className="text-xs font-medium text-muted-foreground tabular-nums">
                          {invitedPlaces(i)} {plural(invitedPlaces(i), ["osoba", "osoby", "osôb"])}
                        </span>
                      }
                    />
                  ))}
                </Rows>
                <More n={waiting.length - 6} />
              </>
            )}
          </CardContent>
        </Panel>

        <Panel id="gaps-h" icon="checklist" title="Na doplnenie na webe" action={<PanelLink href="/admin/obsah">Obsah webu</PanelLink>}>
          <CardContent>
            {gaps.length === 0 ? (
              <EmptyLine>Všetko podstatné je vyplnené.</EmptyLine>
            ) : (
              <>
                <ul className="flex flex-col">
                  {gaps.slice(0, 8).map((g) => (
                    <li key={g.text}>
                      <Link href={g.href} className="adm-press -mx-2 flex min-h-11 items-center gap-3 rounded-lg px-2 py-1.5 text-[0.8125rem] transition-colors duration-150 hover:bg-accent">
                        <span aria-hidden="true" className="size-4 shrink-0 rounded-[5px] border-[1.5px] border-input" />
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

        <Panel id="kitchen-h" icon="cutlery" title="Pre kuchyňu" action={<PanelLink href="/admin/zoznam#kuchyna">Zoznam</PanelLink>}>
          <CardContent>
            <Facts
              items={[
                { label: "Porcie pre dospelých", icon: "adult", value: s.adults },
                { label: "Detské porcie", icon: "child", value: s.kids },
                {
                  label: "So stravou alebo alergiou",
                  icon: "leaf",
                  value: s.diets,
                  note: allergies > 0 ? `z toho ${allergies} s možným alergénom` : undefined,
                },
              ]}
            />
          </CardContent>
        </Panel>

        <Panel id="stay-h" icon="bed" title="Ubytovanie" action={<PanelLink href="/admin/ubytovanie">Zoznam</PanelLink>}>
          <CardContent className="flex flex-col gap-3">
            <Facts
              items={[
                {
                  label: "Na ubytovaní",
                  icon: "people",
                  value: lodging.people,
                  note: `${lodging.households} ${plural(lodging.households, ["domácnosť", "domácnosti", "domácností"])}`,
                },
                {
                  label: "Ešte bez miesta",
                  icon: "home",
                  value: lodging.byPlace[""],
                  note: lodging.byPayer[""] > 0 ? `${lodging.byPayer[""]} bez rozhodnutia, kto platí` : undefined,
                },
              ]}
            />
            {lodging.people > 0 && (
              <Rows>
                {PLACES.filter((p) => lodging.byPlace[p] > 0).map((p) => (
                  <Row
                    key={p}
                    href={`/admin/ubytovanie?vyber=${p}#zoznam`}
                    lead={<span aria-hidden="true" className={cn("mx-1.5 size-2.5 rounded-full", PLACE_FILL[p])} />}
                    title={PLACE_LABEL[p]}
                    meta={`platíme za ${lodging.grid[p].us}, sami ${lodging.grid[p].guest}`}
                    end={<span className="text-xs font-medium text-muted-foreground tabular-nums">{lodging.byPlace[p]}</span>}
                  />
                ))}
              </Rows>
            )}
          </CardContent>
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
