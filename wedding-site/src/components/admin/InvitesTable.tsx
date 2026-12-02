"use client";

import { startTransition, useActionState, useMemo, useState } from "react";
import { removeInvite, toggleReminded } from "@/app/admin/actions";
import { cn } from "cn";
import { initialInviteState } from "@/lib/admin";
import {
  canSettle,
  fold,
  invitedPlaces,
  openPotential,
  reviewKey,
  SIDES,
  type Guests,
  type Invite,
  type InviteStatus,
  type Review,
  type Side,
  type StoredAnswer,
} from "@/lib/records";
import { AssignInvite } from "./AssignInvite";
import { AddToInvite, FitBadge } from "./Matching";
import { ConfirmDelete } from "./ConfirmDelete";
import { InviteAnswer } from "./InviteAnswer";
import { CountPerson, KeepAnswer, SettleReview } from "./Outcomes";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Separator } from "@/components/ui/separator";
import { TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { Dash, Detail, DetailList, EmptyState, FilterChips, RowCard, RowCardFooter, RowCards, RowMeta, SearchBox, Sub, TableCard, Toolbar, ToolbarEnd } from "./DataTable";
import { ActionBar, Drawer } from "./Drawer";
import { ago, formatDay, formatShort, ofPlaces, plural } from "./format";
import { Icon } from "./Icon";
import { Named } from "./Initials";
import { Notice } from "./PageHead";
import { describeReview, FLAG, MATCH_LABEL } from "./review";
import { BulkInvites, InviteEditor, useDraft } from "./InviteForms";
import { MoveInvite, moveForm, PotentialBadge, useMoveInvite } from "./Potential";
import { SortHeader, SortSelect, type Sort } from "./SortHeader";

type Status = InviteStatus | "all";
type Key = "household" | "expected" | "status";

interface Props {
  invites: Invite[];
  answers: StoredAnswer[];
  guests: Guests;
  initialStatus: Status;
  /** Open this invitation on load (from ?id=). */
  initialOpen: string | null;
  couple: string;
  weddingDay: string;
  deadline: string | null;
  siteUrl: string | null;
}

const STATUS: Record<InviteStatus, string> = { coming: "Prídu", declined: "Neprídu", waiting: "Čakáme" };
const order: Record<InviteStatus, number> = { waiting: 0, coming: 1, declined: 2 };

const SORTS: { key: Key; dir: Sort<Key>["dir"]; label: string }[] = [
  { key: "status", dir: "asc", label: "Podľa stavu" },
  { key: "household", dir: "asc", label: "Domácnosť A – Ž" },
  { key: "household", dir: "desc", label: "Domácnosť Ž – A" },
  { key: "expected", dir: "desc", label: "Najviac pozvaných" },
  { key: "expected", dir: "asc", label: "Najmenej pozvaných" },
];

const isEmail = (c: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c);
const phoneDigits = (c: string) => (/^\+?[\d\s/()-]{6,}$/.test(c) ? c.replace(/[^\d+]/g, "") : null);

export function InvitesTable({ invites, answers, guests, initialStatus, initialOpen, couple, weddingDay, deadline, siteUrl }: Props) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<Status>(initialStatus);
  const [side, setSide] = useState<Side | "all">("all");
  const [sort, setSort] = useState<Sort<Key>>({ key: "status", dir: "asc" });
  const [open, setOpen] = useState<string | null>(initialOpen);
  const [mode, setMode] = useState<"view" | "edit" | "remind" | "answer">("view");
  /** A form in the drawer has unsaved edits: a stray tap or swipe mustn't close it. */
  const [dirty, setDirty] = useState(false);

  const answerById = useMemo(() => new Map(answers.map((a) => [a.id, a])), [answers]);
  const inviteById = useMemo(() => new Map(invites.map((i) => [i.id, i])), [invites]);
  const groups = useMemo(() => [...new Set(invites.map((i) => i.group).filter(Boolean))].sort((a, b) => a.localeCompare(b, "sk")), [invites]);
  const rows = useMemo(
    () => invites.map((i) => ({ invite: i, ...(guests.invites[i.id] ?? { status: "waiting" as const, coming: 0, realized: 0, pending: 0, answerIds: [] }) })),
    [invites, guests.invites],
  );
  // Invitation id → answers without an invitation whose best guess is this one.
  const maybe = useMemo(() => {
    const m = new Map<string, { answer: StoredAnswer; kind: keyof typeof MATCH_LABEL }[]>();
    for (const [answerId, list] of Object.entries(guests.suggestions)) {
      const a = answerById.get(answerId);
      if (!a || !list[0]) continue;
      m.set(list[0].inviteId, [...(m.get(list[0].inviteId) ?? []), { answer: a, kind: list[0].kind }]);
    }
    return m;
  }, [guests.suggestions, answerById]);
  const reviewsOf = useMemo(() => {
    const m = new Map<string, Review[]>();
    for (const r of guests.reviews) if ("inviteId" in r && r.inviteId) m.set(r.inviteId, [...(m.get(r.inviteId) ?? []), r]);
    return m;
  }, [guests.reviews]);
  const settledOf = useMemo(() => {
    const m = new Map<string, Review[]>();
    for (const r of guests.settled) if ("inviteId" in r && r.inviteId) m.set(r.inviteId, [...(m.get(r.inviteId) ?? []), r]);
    return m;
  }, [guests.settled]);

  // Potential invitations get a table of their own under the active ones.
  const active = useMemo(() => rows.filter((r) => !r.invite.potential), [rows]);
  const potential = useMemo(() => rows.filter((r) => r.invite.potential), [rows]);
  const matches = useMemo(() => {
    const q = fold(query);
    return (r: (typeof rows)[number]) =>
      (side === "all" || r.invite.side === side) &&
      (!q || fold(`${r.invite.household} ${r.invite.members.join(" ")} ${r.invite.group} ${r.invite.note} ${r.invite.contact}`).includes(q));
  }, [query, side]);
  const visiblePotential = useMemo(
    () => potential.filter(matches).sort((a, b) => a.invite.household.localeCompare(b.invite.household, "sk")),
    [potential, matches],
  );

  const visible = useMemo(() => {
    const dir = sort.dir === "asc" ? 1 : -1;
    return active
      .filter((r) => (status === "all" || r.status === status) && matches(r))
      .sort((a, b) => {
        if (sort.key === "expected") return dir * (invitedPlaces(a.invite, a.realized) - invitedPlaces(b.invite, b.realized));
        if (sort.key === "status") return dir * (order[a.status] - order[b.status]) || a.invite.household.localeCompare(b.invite.household, "sk");
        return dir * a.invite.household.localeCompare(b.invite.household, "sk");
      });
  }, [active, status, matches, sort]);

  const count = (s: Status) => (s === "all" ? active.length : active.filter((r) => r.status === s).length);
  // Potential invitations that all said no have left the potential count (records.ts `openPotential`).
  const potentialPeople = potential.reduce((n, r) => n + openPotential(r.invite, r), 0);
  const potentialDeclined = potential.filter((r) => r.status === "declined").length;
  const current = open && open !== "new" && open !== "bulk" ? rows.find((r) => r.invite.id === open) : undefined;
  const close = () => {
    setDirty(false);
    setOpen(null);
    setMode("view");
  };
  const link = siteUrl ?? (typeof window !== "undefined" ? window.location.origin : "");

  const message = (i: Invite) =>
    [
      `Ahoj${i.household ? `, ${i.household}` : ""}!`,
      `Budeme veľmi radi, ak nám dáte vedieť, či prídete na našu svadbu ${formatDay(weddingDay)}.`,
      `Odpoveď zaberie minútu: ${link}/rsvp${deadline ? ` (prosíme do ${formatDay(deadline)})` : ""}.`,
      couple,
    ].join(" ");

  return (
    <>
      {/* Phones: search, „Ďalšie“ (the list and CSV) and the add button on one line; the status chips
          swiping beside the side filter on the next, both kept under the top bar. */}
      <Toolbar sticky>
        <SearchBox placeholder="Hľadať domácnosť, meno, skupinu…" value={query} onChange={setQuery} className="max-md:w-auto max-md:min-w-0 max-md:flex-1" />
        <div className="flex w-full min-w-0 items-center gap-2 max-md:order-last md:contents">
          <FilterChips
            label="Stav"
            value={status}
            onChange={setStatus}
            className="max-md:w-auto max-md:min-w-0 max-md:flex-1"
            options={(["all", "waiting", "coming", "declined"] as Status[]).map((st) => ({
              id: st,
              label: st === "all" ? "Všetci" : STATUS[st],
              count: count(st),
            }))}
          />
          <NativeSelect aria-label="Strana" value={side} onChange={(e) => setSide(e.target.value as Side | "all")} className="max-md:shrink-0">
            <NativeSelectOption value="all">Obe strany</NativeSelectOption>
            {(Object.keys(SIDES) as Side[]).map((sd) => (
              <NativeSelectOption key={sd} value={sd}>
                {SIDES[sd]}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
        <ToolbarEnd className="max-md:w-auto max-md:flex-nowrap">
          <Button variant="outline" asChild className="max-md:hidden">
            <a href="/admin/export/pozvani" download>
              <Icon name="download" data-icon="inline-start" />
              CSV
            </a>
          </Button>
          <Button type="button" variant="outline" className="max-md:hidden" onClick={() => setOpen("bulk")}>
            Vložiť zoznam
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              {/* asChild hands the trigger its own data-slot, so the button rules for taps and press are added here. */}
              <Button variant="outline" className="adm-press max-md:min-h-11 md:hidden print:hidden">
                Ďalšie
                <Icon name="chevronDown" data-icon="inline-end" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              <DropdownMenuItem className="max-md:min-h-11" onSelect={() => setOpen("bulk")}>
                <Icon name="checklist" />
                Vložiť zoznam
              </DropdownMenuItem>
              <DropdownMenuItem asChild className="max-md:min-h-11">
                <a href="/admin/export/pozvani" download>
                  <Icon name="download" />
                  Stiahnuť CSV
                </a>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Button type="button" onClick={() => setOpen("new")}>
            <Icon name="plus" data-icon="inline-start" />
            Pridať<span className="max-md:sr-only"> pozvánku</span>
          </Button>
        </ToolbarEnd>
      </Toolbar>
      {active.length > 0 && (
        <SortSelect sort={sort} onSort={setSort} options={SORTS}>
          {visible.length === active.length
            ? `${active.length} ${plural(active.length, ["pozvánka", "pozvánky", "pozvánok"])}`
            : `${visible.length} z ${active.length}`}
        </SortSelect>
      )}

      {/* phone:, not max-md:, so the table still prints: paper is narrower than md. */}
      <TableCard className="phone:hidden">
        <TableCaption className="sr-only">
          Aktívne pozvánky, {visible.length} z {active.length}
        </TableCaption>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <SortHeader label="Domácnosť" k="household" sort={sort} onSort={setSort} />
            <TableHead scope="col">Strana</TableHead>
            <TableHead scope="col">Skupina</TableHead>
            <SortHeader label="Pozvaných" k="expected" sort={sort} onSort={setSort} num />
            <SortHeader label="Stav" k="status" sort={sort} onSort={setSort} />
            <TableHead scope="col">Pripomenuté</TableHead>
            <TableHead scope="col">
              <span className="sr-only">Akcie</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {visible.map(({ invite: i, status: st, coming, realized, pending }) => {
            const unsure = openPotential(i, { status: st, realized, pending });
            return (
            <TableRow
              key={i.id}
              onClick={() => (setOpen(i.id), setMode("view"))}
              data-state={open === i.id ? "selected" : undefined}
              aria-selected={open === i.id || undefined}
              className="cursor-pointer"
            >
              <TableHead scope="row" className="h-auto min-w-40 py-2.5 font-semibold whitespace-normal">
                <Named name={i.household} tone={st} wide>
                  <button type="button" className="text-left hover:underline" onClick={(e) => (e.stopPropagation(), setOpen(i.id), setMode("view"))}>
                    {i.household}
                  </button>
                  {i.members.length > 0 && <Sub>{i.members.join(", ")}</Sub>}
                </Named>
              </TableHead>
              <TableCell data-label="Strana">
                <Badge variant={i.side === "bride" ? "bride" : i.side === "groom" ? "groom" : "both"}>{SIDES[i.side]}</Badge>
              </TableCell>
              <TableCell data-label="Skupina" data-empty={!i.group || undefined}>
                {i.group || <Dash />}
              </TableCell>
              <TableCell className="text-right tabular-nums" data-label="Pozvaných">
                {/* The tag sits left of the number, both centred on one line; the number keeps the column's right edge. */}
                <span className="inline-flex items-center gap-2 align-middle">
                  {unsure > 0 && <PotentialBadge n={unsure} compact />}
                  <span className="min-w-[2ch] text-right max-md:min-w-0">{invitedPlaces(i, realized)}</span>
                </span>
              </TableCell>
              <TableCell data-label="Stav" className="whitespace-normal">
                <Badge variant={st}>{STATUS[st]}</Badge>
                {st === "coming" && coming !== invitedPlaces(i, realized) && <Sub>{ofPlaces(coming, invitedPlaces(i, realized))}</Sub>}
                {pending > 0 && <Sub className="font-medium text-foreground">{pending} čaká na potvrdenie</Sub>}
                {(reviewsOf.get(i.id)?.length ?? 0) > 0 && (
                  <span className="mt-1.5 flex flex-wrap gap-1">
                    {[...new Map(reviewsOf.get(i.id)!.map((r) => [r.kind, r])).values()].map((r) => (
                      <Badge key={r.kind} variant="review">
                        {FLAG[r.kind]}
                        {r.kind === "extra" && ` ${r.people.length}`}
                      </Badge>
                    ))}
                  </span>
                )}
                {st === "waiting" && maybe.has(i.id) && (
                  <Sub className="italic">
                    Možno odpovedal(a):{" "}
                    {maybe
                      .get(i.id)!
                      .map((m) => m.answer.name)
                      .join(", ")}
                  </Sub>
                )}
              </TableCell>
              <TableCell className="text-muted-foreground" data-label="Pripomenuté" data-empty={!i.remindedAt || undefined}>
                {i.remindedAt ? formatShort(i.remindedAt) : <Dash />}
              </TableCell>
              <TableCell className="text-right" data-actions="">
                {st === "waiting" && (
                  <Button type="button" variant="outline" size="sm" onClick={(e) => (e.stopPropagation(), setOpen(i.id), setMode("remind"))}>
                    <Icon name="bell" data-icon="inline-start" />
                    Pripomenúť<span className="sr-only"> {i.household}</span>
                  </Button>
                )}
              </TableCell>
            </TableRow>
            );
          })}
        </TableBody>
      </TableCard>
      <RowCards label={`Aktívne pozvánky, ${visible.length} z ${active.length}`}>
        {visible.map(({ invite: i, status: st, coming, realized, pending }) => {
          const places = invitedPlaces(i, realized);
          const extra = openPotential(i, { status: st, realized, pending });
          const flags = [...new Map((reviewsOf.get(i.id) ?? []).map((r) => [r.kind, r])).values()];
          return (
            <RowCard
              key={i.id}
              name={i.household}
              tone={st}
              onOpen={() => (setOpen(i.id), setMode("view"))}
              badge={
                <Badge variant={st}>
                  {STATUS[st]}
                  {st === "coming" && coming !== places && <span className="tabular-nums">{` ${ofPlaces(coming, places)}`}</span>}
                </Badge>
              }
              footer={
                st === "waiting" && (
                  <RowCardFooter
                    action={
                      <Button type="button" variant="ghost" size="sm" onClick={() => (setOpen(i.id), setMode("remind"))}>
                        <Icon name="bell" data-icon="inline-start" />
                        Pripomenúť<span className="sr-only"> {i.household}</span>
                      </Button>
                    }
                  >
                    {i.remindedAt ? `Pripomenuté ${formatShort(i.remindedAt)}` : "Nepripomenuté"}
                  </RowCardFooter>
                )
              }
            >
              {i.members.length > 0 && <p className="-mt-1 line-clamp-2 text-[0.8125rem] text-muted-foreground">{i.members.join(", ")}</p>}
              <RowMeta>
                <Badge variant={i.side === "bride" ? "bride" : i.side === "groom" ? "groom" : "both"}>{SIDES[i.side]}</Badge>
                {i.group && <span>{i.group}</span>}
                <span className="tabular-nums">
                  {places} {plural(places, ["osoba", "osoby", "osôb"])}
                </span>
                {extra > 0 && <PotentialBadge n={extra} compact />}
              </RowMeta>
              {pending > 0 && <p className="text-xs font-medium">{pending} čaká na potvrdenie</p>}
              {flags.length > 0 && (
                <span className="flex flex-wrap gap-1">
                  {flags.map((r) => (
                    <Badge key={r.kind} variant="review">
                      {FLAG[r.kind]}
                      {r.kind === "extra" && ` ${r.people.length}`}
                    </Badge>
                  ))}
                </span>
              )}
              {st === "waiting" && maybe.has(i.id) && (
                <p className="text-xs text-muted-foreground italic">
                  Možno odpovedal(a):{" "}
                  {maybe
                    .get(i.id)!
                    .map((m) => m.answer.name)
                    .join(", ")}
                </p>
              )}
            </RowCard>
          );
        })}
      </RowCards>
      {active.length === 0 && rows.length > 0 ? (
        <EmptyState>Zatiaľ nie je aktívna žiadna pozvánka. Keď sa rozhodnete, presuňte hostí medzi aktívne pozvánky.</EmptyState>
      ) : rows.length === 0 ? (
        <EmptyState
          title="Zoznam pozvaných je prázdny"
          action={
            <Button type="button" onClick={() => setOpen("bulk")}>
              Vložiť zoznam
            </Button>
          }
        >
          Pridajte domácnosti, ktoré pozývate. Odpovede z webu sa k nim priradia podľa mien a uvidíte, kto ešte neodpovedal. Celý zoznam vložíte naraz
          cez „Vložiť zoznam“.
        </EmptyState>
      ) : visible.length === 0 ? (
        <EmptyState
          action={
            <Button variant="outline" onClick={() => (setQuery(""), setStatus("all"), setSide("all"))}>
              Zrušiť filter
            </Button>
          }
        >
          Tomuto výberu nič nezodpovedá.
        </EmptyState>
      ) : null}

      {potential.length > 0 && (
        <section aria-labelledby="uninvited-h" className="mt-4 flex flex-col gap-3">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            {/* Linked from the overview (#uninvited-h): below lg it lands under the sticky search and filters too. */}
            <h2 id="uninvited-h" className="flex items-center gap-2 font-heading text-lg font-semibold max-lg:scroll-mt-28">
              <Icon name="mailAdd" className="text-muted-foreground" />
              Zatiaľ nepozvaní hostia
              <Badge variant="outline" className="border-dashed tabular-nums">
                {potential.length}
              </Badge>
            </h2>
            <p className="text-xs text-muted-foreground">
              {potentialPeople} {plural(potentialPeople, ["človek", "ľudia", "ľudí"])} · nerátajú sa do počtov ani rozdelení, kým ich nepresuniete medzi
              aktívne pozvánky{potentialDeclined > 0 && ` · ${potentialDeclined} ${plural(potentialDeclined, ["domácnosť odmietla", "domácnosti odmietli", "domácností odmietlo"])}`}
            </p>
          </div>
          <TableCard className="bg-muted/40 phone:hidden [&_thead_th]:bg-muted/70!">
            <TableCaption className="sr-only">
              Zatiaľ nepozvaní hostia, {visiblePotential.length} z {potential.length}
            </TableCaption>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead scope="col">Domácnosť</TableHead>
                <TableHead scope="col">Strana</TableHead>
                <TableHead scope="col">Skupina</TableHead>
                <TableHead scope="col" className="text-right">
                  Ľudí
                </TableHead>
                <TableHead scope="col">
                  <span className="sr-only">Akcie</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visiblePotential.map(({ invite: i, status: st }) => (
                <TableRow
                  key={i.id}
                  onClick={() => (setOpen(i.id), setMode("view"))}
                  data-state={open === i.id ? "selected" : undefined}
                  aria-selected={open === i.id || undefined}
                  className="cursor-pointer"
                >
                  <TableHead scope="row" className="h-auto min-w-40 py-2.5 font-semibold whitespace-normal">
                    <Named name={i.household} wide>
                      <button type="button" className="text-left hover:underline" onClick={(e) => (e.stopPropagation(), setOpen(i.id), setMode("view"))}>
                        {i.household}
                      </button>
                      {i.members.length > 0 && <Sub>{i.members.join(", ")}</Sub>}
                      {st === "coming" && <Sub className="font-medium text-foreground">Prišla odpoveď: prídu</Sub>}
                      {st === "declined" && (
                        <span className="mt-1 flex">
                          <Badge variant="declined">Odmietli</Badge>
                        </span>
                      )}
                    </Named>
                  </TableHead>
                  <TableCell data-label="Strana">
                    <Badge variant={i.side === "bride" ? "bride" : i.side === "groom" ? "groom" : "both"}>{SIDES[i.side]}</Badge>
                  </TableCell>
                  <TableCell data-label="Skupina" data-empty={!i.group || undefined}>
                    {i.group || <Dash />}
                  </TableCell>
                  <TableCell className="text-right tabular-nums" data-label="Ľudí">
                    {i.expected}
                  </TableCell>
                  <TableCell className="text-right" data-actions="">
                    {st !== "declined" && <MoveInvite invite={i} size="sm" />}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </TableCard>
          <RowCards label={`Zatiaľ nepozvaní hostia, ${visiblePotential.length} z ${potential.length}`}>
            {visiblePotential.map(({ invite: i, status: st }) => (
              <RowCard
                key={i.id}
                name={i.household}
                onOpen={() => (setOpen(i.id), setMode("view"))}
                className="bg-muted/40"
                footer={st !== "declined" && <RowCardFooter action={<MoveInvite invite={i} size="sm" variant="outline" />} />}
              >
                {i.members.length > 0 && <p className="-mt-1 line-clamp-2 text-[0.8125rem] text-muted-foreground">{i.members.join(", ")}</p>}
                <RowMeta>
                  <Badge variant={i.side === "bride" ? "bride" : i.side === "groom" ? "groom" : "both"}>{SIDES[i.side]}</Badge>
                  {i.group && <span>{i.group}</span>}
                  <span className="tabular-nums">
                    {i.expected} {plural(i.expected, ["osoba", "osoby", "osôb"])}
                  </span>
                </RowMeta>
                {st === "coming" && <p className="text-xs font-medium">Prišla odpoveď: prídu</p>}
                {st === "declined" && (
                  <span className="flex">
                    <Badge variant="declined">Odmietli</Badge>
                  </span>
                )}
              </RowCard>
            ))}
          </RowCards>
          {visiblePotential.length === 0 && <EmptyState>Tomuto výberu nič nezodpovedá.</EmptyState>}
        </section>
      )}

      <Drawer
        open={open === "new" || open === "bulk" || current !== undefined}
        onClose={close}
        keep={dirty}
        title={open === "new" ? "Nová pozvánka" : open === "bulk" ? "Vložiť zoznam pozvaných" : (current?.invite.household ?? "")}
        sub={
          current &&
          `${current.invite.potential ? "Zatiaľ nepozvaní · " : ""}${SIDES[current.invite.side]}${current.invite.group ? ` · ${current.invite.group}` : ""} · ${current.invite.expected} ${plural(current.invite.expected, ["osoba", "osoby", "osôb"])}`
        }
      >
        {/* Keyed by what the drawer shows, so switching between the detail and a form fades instead of jumping. */}
        <div key={open === "new" || open === "bulk" ? open : mode} className="adm-fade">
          {open === "new" ? (
            <InviteEditor groups={groups} onDone={close} onDirty={setDirty} />
          ) : open === "bulk" ? (
            <BulkInvites groups={groups} onDone={close} onDirty={setDirty} />
          ) : current && mode === "edit" ? (
            <InviteEditor key={current.invite.id} invite={current.invite} groups={groups} onDone={() => setMode("view")} onDirty={setDirty} />
          ) : current && mode === "remind" ? (
            <Reminder invite={current.invite} text={message(current.invite)} onBack={() => setMode("view")} onDirty={setDirty} />
          ) : current && mode === "answer" ? (
            <InviteAnswer key={current.invite.id} invite={current.invite} onDone={() => setMode("view")} onDirty={setDirty} />
          ) : current ? (
            <div className="flex flex-col gap-5">
              {(reviewsOf.get(current.invite.id) ?? []).map((r) => {
                const t = describeReview(r, answerById, inviteById);
                return (
                  <Notice key={t.key} tone="review">
                    <strong>{FLAG[r.kind]}.</strong> {t.detail}
                    {canSettle(r, answerById) && (
                      <div className="mt-2 flex">
                        <SettleReview reviewKey={reviewKey(r)} hint={current.invite.household} />
                      </div>
                    )}
                  </Notice>
                );
              })}
              {(settledOf.get(current.invite.id) ?? []).map((r) => (
                <div key={reviewKey(r)} className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                  <Icon name="checkCircle" className="size-4 text-coming" />
                  Vyriešené: {FLAG[r.kind]}
                  <SettleReview reviewKey={reviewKey(r)} undo hint={`${FLAG[r.kind]}, ${current.invite.household}`} />
                </div>
              ))}
              {current.invite.potential && (
                <Notice tone="info">
                  <strong>Zatiaľ nepozvaní.</strong> Títo ľudia sa nerátajú do počtov ani rozdelení, kým pozvánku nepresuniete medzi aktívne.
                </Notice>
              )}
              <DetailList>
                <Detail label="Stav">
                  <span className="flex flex-wrap items-center gap-1.5">
                    <Badge variant={current.status}>{STATUS[current.status]}</Badge>
                    {current.status === "coming" && !current.invite.potential && (
                      <span className="text-muted-foreground">{ofPlaces(current.coming, invitedPlaces(current.invite, current.realized))}</span>
                    )}
                    {current.status === "declined" && current.invite.potential && <Badge variant="declined">Odmietli</Badge>}
                    {openPotential(current.invite, current) > 0 && <PotentialBadge n={openPotential(current.invite, current)} whole={current.invite.potential} />}
                  </span>
                  {/* The badge's hover title, in words for a phone. */}
                  {!current.invite.potential && openPotential(current.invite, current) > 0 && (
                    <Sub>Potenciálni sa do počtov nezarátajú, kým nepríde ich odpoveď alebo ich nepotvrdíte.</Sub>
                  )}
                </Detail>
                {current.invite.members.length > 0 && (
                  <Detail label="Mená na pozvánke">
                    <span className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
                      {current.invite.members.map((m, n) => (
                        <span key={m} className="inline-flex items-center gap-1">
                          {m}
                          {!current.invite.potential && current.invite.potentialMembers.includes(m) && (
                            <Badge variant="potential">
                              <Icon name="userQuestion" data-icon="inline-start" />
                              možno
                            </Badge>
                          )}
                          {n < current.invite.members.length - 1 && ","}
                        </span>
                      ))}
                    </span>
                  </Detail>
                )}
                {!current.invite.potential && current.invite.potentialSlots > 0 && (
                  <Detail label="Bez mena, potenciálne">
                    {current.invite.potentialSlots} {plural(current.invite.potentialSlots, ["miesto", "miesta", "miest"])}
                  </Detail>
                )}
                {current.coming + current.pending > 0 && (
                  <Detail
                    label={`Kto príde (${current.invite.potential ? `${current.coming} z 0` : ofPlaces(current.coming, invitedPlaces(current.invite, current.realized))}${current.pending ? `, ${current.pending} čaká na potvrdenie` : ""})`}
                  >
                    <ul className="flex flex-col divide-y divide-border">
                      {[...guests.people, ...guests.pending, ...guests.dropped]
                        .filter((p) => p.inviteId === current.invite.id)
                        .map((p, n) => (
                          <li key={`${p.answerId}-${n}`} className="flex flex-wrap items-center justify-between gap-2 py-2 first:pt-0 last:pb-0">
                            <span className="flex flex-wrap items-center gap-1.5 font-semibold">
                              {p.dropped ? <s className="text-muted-foreground">{p.name}</s> : p.name}
                              {p.kid && <Badge variant="info">dieťa</Badge>}
                              <FitBadge person={p} invites={inviteById} />
                            </span>
                            <div className="flex flex-wrap items-start gap-1 max-md:gap-2 touch:gap-2">
                              {p.pending === "place" && (
                                <AddToInvite inviteId={current.invite.id} names={[p.name]} grow={false} confirm label="Potvrdiť" hint={p.name} variant="default" />
                              )}
                              {/* Someone named on another invitation would end up on two. */}
                              {!p.pending && !p.dropped && !p.alsoOn && (p.fit === "extra" || p.fit === "slot") && (
                                <AddToInvite
                                  inviteId={current.invite.id}
                                  names={[p.name]}
                                  grow={p.fit === "extra"}
                                  label={p.fit === "extra" ? "Pridať na pozvánku" : "Doplniť meno"}
                                  hint={p.name}
                                  variant={p.fit === "extra" ? "outline" : "ghost"}
                                />
                              )}
                              {(p.dropped === "excluded" || (!p.dropped && (p.fit === "extra" || p.pending === "place"))) && (
                                <CountPerson answerId={p.answerId} name={p.name} counted={!p.dropped} />
                              )}
                            </div>
                          </li>
                        ))}
                    </ul>
                  </Detail>
                )}
                <Detail label="Odpovede">
                  {current.answerIds.length ? (
                    <AnswerList answers={current.answerIds.map((id) => answerById.get(id)).filter((a) => a !== undefined)} guests={guests} />
                  ) : (
                    <span className="text-muted-foreground">Zatiaľ žiadna</span>
                  )}
                  {maybe.has(current.invite.id) && (
                    <ul className="mt-2.5 flex flex-col gap-1.5" aria-label="Odpovede, ktoré môžu patriť k tejto pozvánke">
                      {maybe.get(current.invite.id)!.map(({ answer: a, kind }) => (
                        <li
                          key={a.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-highlight px-3 py-2 ring-1 ring-border"
                        >
                          <span className="min-w-0">
                            <strong className="font-semibold">{a.name}</strong>
                            <Sub>
                              {MATCH_LABEL[kind]} · {a.attending ? `${a.guests} ${plural(a.guests, ["osoba", "osoby", "osôb"])}` : "nepríde"} ·{" "}
                              {ago(a.submittedAt)}
                            </Sub>
                          </span>
                          <AssignInvite answerId={a.id} inviteId={current.invite.id} label="Priradiť" hint={`odpoveď ${a.name}`} done={`Priradené: ${a.name}`} />
                        </li>
                      ))}
                    </ul>
                  )}
                </Detail>
                <Detail label="Kontakt">{current.invite.contact ? <Contact value={current.invite.contact} /> : <Dash />}</Detail>
                {current.invite.note && (
                  <Detail label="Poznámka" className="whitespace-pre-line [overflow-wrap:anywhere]">
                    {current.invite.note}
                  </Detail>
                )}
                <Detail label="Pripomenuté">
                  {current.invite.remindedAt ? formatShort(current.invite.remindedAt) : <span className="text-muted-foreground">Nie</span>}
                </Detail>
              </DetailList>
              <InviteActions key={current.invite.updatedAt} invite={current.invite} waiting={current.status === "waiting"} onMode={setMode} onDeleted={close} />
            </div>
          ) : null}
        </div>
      </Drawer>
    </>
  );
}

/**
 * The detail's buttons. Wide screens show them all. On phones the bar keeps „Upraviť“ and the
 * likeliest next step (move a not-yet-invited household in, remind one that's waiting, else
 * write down an answer); the rest wait in „Ďalšie“, and deleting keeps its own line.
 */
function InviteActions({
  invite,
  waiting,
  onMode,
  onDeleted,
}: {
  invite: Invite;
  /** No reply yet. */
  waiting: boolean;
  onMode: (m: "edit" | "remind" | "answer") => void;
  onDeleted: () => void;
}) {
  // The move's state lives here, not in the menu item, which unmounts as the menu closes.
  const [moved, move, moving] = useMoveInvite(invite);
  const remind = waiting && !invite.potential;
  const next = invite.potential ? "move" : remind ? "remind" : "answer";
  const onPhone = (what: typeof next) => (next === what ? undefined : "max-md:hidden");
  return (
    <ActionBar>
      <ActionBar.Danger>
        <ConfirmDelete id={invite.id} what={`pozvánku ${invite.household}`} action={removeInvite} initial={initialInviteState} onDone={onDeleted} />
      </ActionBar.Danger>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" className="adm-press max-md:min-h-11 md:hidden" disabled={moving} aria-busy={moving || undefined}>
            {moving ? "Presúvam…" : "Ďalšie"}
            <Icon name="chevronDown" data-icon="inline-end" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-60">
          {next !== "answer" && (
            <DropdownMenuItem className="max-md:min-h-11" onSelect={() => onMode("answer")}>
              <Icon name="answers" />
              Zapísať odpoveď
            </DropdownMenuItem>
          )}
          {next !== "move" && (
            <DropdownMenuItem className="max-md:min-h-11" onSelect={() => startTransition(() => move(moveForm(invite)))}>
              <Icon name={invite.potential ? "mailAdd" : "undo"} />
              {invite.potential ? "Presunúť medzi aktívne" : "Presunúť medzi nepozvaných"}
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <MoveInvite invite={invite} className={onPhone("move")} />
      <Button type="button" variant="outline" className={onPhone("answer")} onClick={() => onMode("answer")}>
        <Icon name="answers" data-icon="inline-start" />
        Zapísať odpoveď
      </Button>
      {remind && (
        <Button type="button" variant="outline" onClick={() => onMode("remind")}>
          <Icon name="bell" data-icon="inline-start" />
          Pripomenúť
        </Button>
      )}
      <Button type="button" onClick={() => onMode("edit")}>
        <Icon name="edit" data-icon="inline-start" />
        Upraviť
      </Button>
      {moved.status === "error" && <FieldError className="basis-full max-md:basis-full!">{moved.message}</FieldError>}
    </ActionBar>
  );
}

/** A contact that looks like a phone number or an e-mail, as a link that calls or writes. */
function Contact({ value }: { value: string }) {
  const phone = phoneDigits(value);
  const href = isEmail(value) ? `mailto:${value}` : phone ? `tel:${phone}` : null;
  if (!href) return <span className="[overflow-wrap:anywhere]">{value}</span>;
  return (
    <a href={href} className="font-medium underline underline-offset-3 [overflow-wrap:anywhere] touch:inline-flex touch:min-h-11 touch:items-center">
      {value}
    </a>
  );
}

/**
 * An invitation's answers, newest first. With several, each says whether it is the
 * newer or an older one; a replaced one can come back („Vrátiť“), and any one can be
 * kept as the one that counts („Ponechať túto“).
 */
function AnswerList({ answers, guests }: { answers: StoredAnswer[]; guests: Guests }) {
  const sorted = [...answers].sort((a, b) => b.submittedAt.localeCompare(a.submittedAt) || b.id.localeCompare(a.id));
  const live = sorted.filter((a) => !(a.id in guests.superseded));
  return (
    <ul className="flex flex-col divide-y divide-border">
      {sorted.map((a, n) => {
        const replaced = a.id in guests.superseded;
        return (
          <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2 first:pt-0 last:pb-0">
            <span className="min-w-0">
              <span className="flex flex-wrap items-center gap-1.5">
                <a
                  href={`/admin/odpovede?id=${a.id}`}
                  className={cn(
                    "underline underline-offset-3 touch:inline-flex touch:min-h-11 touch:items-center",
                    replaced ? "text-muted-foreground" : "font-medium",
                  )}
                >
                  {a.name}
                </a>
                {sorted.length > 1 && <Badge variant={n === 0 ? "info" : "outline"}>{n === 0 ? "novšia" : "staršia"}</Badge>}
                {replaced && <Badge variant="outline">{guests.superseded[a.id] ? "Nahradená novšou" : "Odložená"}</Badge>}
              </span>
              <Sub className="mt-0.5">
                {a.attending ? `${a.guests} ${plural(a.guests, ["osoba", "osoby", "osôb"])}` : "nepríde"} · {ago(a.submittedAt)}
                {replaced ? " · nerátame" : a.attending && guests.counted[a.id] < a.guests && ` · rátame ${guests.counted[a.id]}`}
              </Sub>
            </span>
            {(replaced || live.length > 1) && (
              <div className="flex flex-wrap items-start gap-1 max-md:gap-2 touch:gap-2">
                <KeepAnswer answerId={a.id} only hint={`odpoveď ${a.name}, ${ago(a.submittedAt)}`} />
                {replaced && <KeepAnswer answerId={a.id} hint={`odpoveď ${a.name}, ${ago(a.submittedAt)}`} />}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** The reminder: a ready message to copy, or to open in SMS or e-mail, then mark as sent. */
function Reminder({ invite, text, onBack, onDirty }: { invite: Invite; text: string; onBack: () => void; onDirty?: (dirty: boolean) => void }) {
  const [draft, setDraft] = useState(text);
  const edits = useDraft(onDirty);
  const [copied, setCopied] = useState(false);
  const [state, mark, pending] = useActionState(toggleReminded, initialInviteState);
  const phone = phoneDigits(invite.contact);
  const email = isEmail(invite.contact) ? invite.contact : null;

  return (
    <FieldGroup>
      <Field>
        <FieldLabel htmlFor="remind-text">Správa</FieldLabel>
        <Textarea id="remind-text" rows={6} className="min-h-40" value={draft} onChange={(e) => (edits.edit(), setDraft(e.target.value))} />
        <FieldDescription>Upravte ju podľa seba. Odkaz vedie priamo na formulár.</FieldDescription>
      </Field>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(draft);
              setCopied(true);
            } catch {
              setCopied(false);
            }
          }}
        >
          <Icon name={copied ? "check" : "copy"} data-icon="inline-start" />
          {copied ? "Skopírované" : "Kopírovať"}
        </Button>
        {phone && (
          <Button variant="outline" asChild>
            <a href={`sms:${phone}?&body=${encodeURIComponent(draft)}`}>
              <Icon name="phone" data-icon="inline-start" />
              SMS
            </a>
          </Button>
        )}
        {email && (
          <Button variant="outline" asChild>
            <a href={`mailto:${email}?subject=${encodeURIComponent("Prídete na našu svadbu?")}&body=${encodeURIComponent(draft)}`}>
              <Icon name="message" data-icon="inline-start" />
              E-mail
            </a>
          </Button>
        )}
      </div>
      {!invite.contact && <FieldDescription>Pridajte kontakt v úprave pozvánky a ponúkne sa aj SMS alebo e-mail.</FieldDescription>}
      <Separator />
      <form action={mark} className="flex flex-wrap items-center gap-2">
        <input type="hidden" name="id" value={invite.id} />
        <input type="hidden" name="reminded" value={invite.remindedAt ? "no" : "yes"} />
        <Button type="submit" variant="outline" disabled={pending}>
          <Icon name="check" data-icon="inline-start" />
          {invite.remindedAt ? "Zrušiť označenie" : "Označiť ako pripomenuté"}
        </Button>
        <Button type="button" variant="ghost" onClick={onBack}>
          Späť
        </Button>
        {state.status === "saved" && (
          <span className="text-xs font-semibold text-coming" role="status">
            Uložené
          </span>
        )}
        {state.status === "error" && <FieldError>{state.message}</FieldError>}
      </form>
    </FieldGroup>
  );
}
