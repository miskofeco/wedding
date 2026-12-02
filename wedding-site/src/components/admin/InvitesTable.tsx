"use client";

import { useActionState, useMemo, useState } from "react";
import { moveInvite, removeInvite, toggleReminded } from "@/app/admin/actions";
import { initialInviteState } from "@/lib/admin";
import { fold, invitedPlaces, SIDES, type Guests, type Invite, type InviteStatus, type Review, type Side, type StoredAnswer } from "@/lib/records";
import { AssignInvite } from "./AssignInvite";
import { AddToInvite, FitBadge } from "./Matching";
import { ConfirmDelete } from "./ConfirmDelete";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Separator } from "@/components/ui/separator";
import { TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { Dash, Detail, DetailList, EmptyState, FilterChips, SearchBox, Sub, TableCard, Toolbar, ToolbarEnd } from "./DataTable";
import { Drawer } from "./Drawer";
import { ago, formatDay, formatShort, plural } from "./format";
import { Icon } from "./Icon";
import { Named } from "./Initials";
import { Notice } from "./PageHead";
import { describeReview, FLAG, MATCH_LABEL } from "./review";
import { BulkInvites, InviteEditor } from "./InviteForms";
import { SortHeader, type Sort } from "./SortHeader";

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

/** People on an active invitation still only potential (a reply makes them real). */
const openPotential = (i: Invite, coming: number) => (i.potential ? i.expected : i.expected - invitedPlaces(i, coming));

/** The potential tag: peony, dashed, with the count. */
function PotentialBadge({ n, whole = false }: { n: number; whole?: boolean }) {
  return (
    <Badge variant="potential" title={whole ? "Potenciálna pozvánka: nezaráta sa do počtov" : "Potenciálni ľudia: nezarátajú sa do počtov"}>
      <Icon name="userQuestion" data-icon="inline-start" />
      {whole ? "Potenciálna" : `+${n} ${plural(n, ["potenciálny", "potenciálni", "potenciálnych"])}`}
    </Badge>
  );
}

/** Moves an invitation between the active and the potential ones; the page refreshes with the new counts. */
function MoveInvite({ invite, size = "default" }: { invite: Invite; size?: "default" | "sm" }) {
  const [state, action, pending] = useActionState(moveInvite, initialInviteState);
  return (
    <form action={action} className="inline-flex flex-wrap items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
      <input type="hidden" name="id" value={invite.id} />
      <input type="hidden" name="updatedAt" value={invite.updatedAt} />
      <input type="hidden" name="potential" value={invite.potential ? "0" : "1"} />
      <Button type="submit" size={size} variant="outline" disabled={pending} aria-busy={pending || undefined}>
        <Icon name={invite.potential ? "mailAdd" : "userQuestion"} data-icon="inline-start" />
        {pending ? "Presúvam…" : invite.potential ? "Presunúť medzi aktívne" : "Presunúť medzi potenciálne"}
        <span className="sr-only"> {invite.household}</span>
      </Button>
      {state.status === "error" && <FieldError>{state.message}</FieldError>}
    </form>
  );
}

const isEmail = (c: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c);
const phoneDigits = (c: string) => (/^\+?[\d\s/()-]{6,}$/.test(c) ? c.replace(/[^\d+]/g, "") : null);

export function InvitesTable({ invites, answers, guests, initialStatus, initialOpen, couple, weddingDay, deadline, siteUrl }: Props) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<Status>(initialStatus);
  const [side, setSide] = useState<Side | "all">("all");
  const [sort, setSort] = useState<Sort<Key>>({ key: "status", dir: "asc" });
  const [open, setOpen] = useState<string | null>(initialOpen);
  const [mode, setMode] = useState<"view" | "edit" | "remind">("view");

  const answerById = useMemo(() => new Map(answers.map((a) => [a.id, a])), [answers]);
  const inviteById = useMemo(() => new Map(invites.map((i) => [i.id, i])), [invites]);
  const groups = useMemo(() => [...new Set(invites.map((i) => i.group).filter(Boolean))].sort((a, b) => a.localeCompare(b, "sk")), [invites]);
  const rows = useMemo(
    () => invites.map((i) => ({ invite: i, ...(guests.invites[i.id] ?? { status: "waiting" as const, coming: 0, answerIds: [] }) })),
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
        if (sort.key === "expected") return dir * (invitedPlaces(a.invite, a.coming) - invitedPlaces(b.invite, b.coming));
        if (sort.key === "status") return dir * (order[a.status] - order[b.status]) || a.invite.household.localeCompare(b.invite.household, "sk");
        return dir * a.invite.household.localeCompare(b.invite.household, "sk");
      });
  }, [active, status, matches, sort]);

  const count = (s: Status) => (s === "all" ? active.length : active.filter((r) => r.status === s).length);
  const current = open && open !== "new" && open !== "bulk" ? rows.find((r) => r.invite.id === open) : undefined;
  const close = () => {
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
      <Toolbar>
        <SearchBox placeholder="Hľadať domácnosť, meno, skupinu…" value={query} onChange={setQuery} />
        <FilterChips
          label="Stav"
          value={status}
          onChange={setStatus}
          options={(["all", "waiting", "coming", "declined"] as Status[]).map((st) => ({
            id: st,
            label: st === "all" ? "Všetci" : STATUS[st],
            count: count(st),
          }))}
        />
        <NativeSelect aria-label="Strana" value={side} onChange={(e) => setSide(e.target.value as Side | "all")} className="max-md:w-full">
          <NativeSelectOption value="all">Obe strany</NativeSelectOption>
          {(Object.keys(SIDES) as Side[]).map((sd) => (
            <NativeSelectOption key={sd} value={sd}>
              {SIDES[sd]}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <ToolbarEnd>
          <Button variant="outline" asChild>
            <a href="/admin/export/pozvani" download>
              <Icon name="download" data-icon="inline-start" />
              CSV
            </a>
          </Button>
          <Button type="button" variant="outline" onClick={() => setOpen("bulk")}>
            Vložiť zoznam
          </Button>
          <Button type="button" onClick={() => setOpen("new")}>
            <Icon name="plus" data-icon="inline-start" />
            Pridať pozvánku
          </Button>
        </ToolbarEnd>
      </Toolbar>

      <TableCard>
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
          {visible.map(({ invite: i, status: st, coming }) => (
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
                {invitedPlaces(i, coming)}
                {openPotential(i, coming) > 0 && (
                  <span className="mt-1 flex justify-end max-md:inline-flex max-md:mt-0 max-md:ml-2">
                    <PotentialBadge n={openPotential(i, coming)} />
                  </span>
                )}
              </TableCell>
              <TableCell data-label="Stav" className="whitespace-normal">
                <Badge variant={st}>{STATUS[st]}</Badge>
                {st === "coming" && coming !== invitedPlaces(i, coming) && (
                  <Sub>
                    {coming} z {invitedPlaces(i, coming)}
                  </Sub>
                )}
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
          ))}
        </TableBody>
      </TableCard>
      {active.length === 0 && rows.length > 0 ? (
        <EmptyState>Všetky pozvánky sú zatiaľ potenciálne. Keď sa rozhodnete, presuňte ich medzi aktívne.</EmptyState>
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
        <section aria-labelledby="potential-h" className="mt-4 flex flex-col gap-3">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h2 id="potential-h" className="flex items-center gap-2 font-heading text-lg font-semibold">
              <Icon name="userQuestion" className="text-potential" />
              Potenciálne pozvánky
              <Badge variant="potential" className="tabular-nums">
                {potential.length}
              </Badge>
            </h2>
            <p className="text-xs text-muted-foreground">
              {potential.reduce((n, r) => n + r.invite.expected, 0)}{" "}
              {plural(potential.reduce((n, r) => n + r.invite.expected, 0), ["človek", "ľudia", "ľudí"])} · nerátajú sa do počtov ani rozdelení, kým ich
              nepresuniete medzi aktívne
            </p>
          </div>
          <TableCard className="bg-potential-soft/25 ring-potential/30 [&_thead_th]:bg-potential-soft/40!">
            <TableCaption className="sr-only">
              Potenciálne pozvánky, {visiblePotential.length} z {potential.length}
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
                      {st !== "waiting" && <Sub className="font-medium text-foreground">Prišla odpoveď: {STATUS[st].toLowerCase()}</Sub>}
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
                    <MoveInvite invite={i} size="sm" />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </TableCard>
          {visiblePotential.length === 0 && <EmptyState>Tomuto výberu nič nezodpovedá.</EmptyState>}
        </section>
      )}

      <Drawer
        open={open === "new" || open === "bulk" || current !== undefined}
        onClose={close}
        title={open === "new" ? "Nová pozvánka" : open === "bulk" ? "Vložiť zoznam pozvaných" : (current?.invite.household ?? "")}
        sub={
          current &&
          `${current.invite.potential ? "Potenciálna · " : ""}${SIDES[current.invite.side]}${current.invite.group ? ` · ${current.invite.group}` : ""} · ${current.invite.expected} ${plural(current.invite.expected, ["osoba", "osoby", "osôb"])}`
        }
      >
        {open === "new" ? (
          <InviteEditor groups={groups} onDone={close} />
        ) : open === "bulk" ? (
          <BulkInvites groups={groups} onDone={close} />
        ) : current && mode === "edit" ? (
          <InviteEditor invite={current.invite} groups={groups} onDone={() => setMode("view")} />
        ) : current && mode === "remind" ? (
          <Reminder invite={current.invite} text={message(current.invite)} onBack={() => setMode("view")} />
        ) : current ? (
          <div className="flex flex-col gap-5">
            {(reviewsOf.get(current.invite.id) ?? []).map((r) => {
              const t = describeReview(r, answerById, inviteById);
              return (
                <Notice key={t.key} tone="review">
                  <strong>{FLAG[r.kind]}.</strong> {t.detail}
                </Notice>
              );
            })}
            {current.invite.potential && (
              <Notice tone="info">
                <strong>Potenciálna pozvánka.</strong> Jej ľudia sa nerátajú do počtov ani rozdelení, kým ju nepresuniete medzi aktívne.
              </Notice>
            )}
            <DetailList>
              <Detail label="Stav">
                <span className="flex flex-wrap items-center gap-1.5">
                  <Badge variant={current.status}>{STATUS[current.status]}</Badge>
                  {current.status === "coming" && !current.invite.potential && (
                    <span className="text-muted-foreground">
                      {current.coming} z {invitedPlaces(current.invite, current.coming)}
                    </span>
                  )}
                  {openPotential(current.invite, current.coming) > 0 && (
                    <PotentialBadge n={openPotential(current.invite, current.coming)} whole={current.invite.potential} />
                  )}
                </span>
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
              {current.coming > 0 && (
                <Detail label={`Kto príde (${current.coming} z ${current.invite.potential ? current.invite.expected : invitedPlaces(current.invite, current.coming)})`}>
                  <ul className="flex flex-col divide-y divide-border">
                    {guests.people
                      .filter((p) => p.inviteId === current.invite.id)
                      .map((p, n) => (
                        <li key={`${p.answerId}-${n}`} className="flex flex-wrap items-center justify-between gap-2 py-2 first:pt-0 last:pb-0">
                          <span className="flex flex-wrap items-center gap-1.5 font-semibold">
                            {p.name}
                            {p.kid && <Badge variant="info">dieťa</Badge>}
                            <FitBadge person={p} invites={inviteById} />
                          </span>
                          {(p.fit === "extra" || p.fit === "slot") && (
                            <AddToInvite
                              inviteId={current.invite.id}
                              names={[p.name]}
                              grow={p.fit === "extra"}
                              label={p.fit === "extra" ? "Pridať na pozvánku" : "Doplniť meno"}
                              hint={p.name}
                              variant={p.fit === "extra" ? "outline" : "ghost"}
                            />
                          )}
                        </li>
                      ))}
                  </ul>
                </Detail>
              )}
              <Detail label="Odpovede">
                {current.answerIds.length ? (
                  <ul className="flex flex-col gap-1">
                    {current.answerIds
                      .map((id) => answerById.get(id))
                      .filter((a) => a !== undefined)
                      .map((a) => (
                        <li key={a.id}>
                          <a href={`/admin/odpovede?id=${a.id}`} className="font-medium underline underline-offset-3">
                            {a.name}
                          </a>{" "}
                          <span className="text-muted-foreground">
                            {a.attending ? `${a.guests} ${plural(a.guests, ["osoba", "osoby", "osôb"])}` : "nepríde"} · {ago(a.submittedAt)}
                            {a.attending && guests.counted[a.id] < a.guests && ` · rátame ${guests.counted[a.id]}`}
                          </span>
                        </li>
                      ))}
                  </ul>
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
                        <AssignInvite answerId={a.id} inviteId={current.invite.id} label="Priradiť" hint={`odpoveď ${a.name}`} />
                      </li>
                    ))}
                  </ul>
                )}
              </Detail>
              <Detail label="Kontakt">{current.invite.contact || <Dash />}</Detail>
              {current.invite.note && (
                <Detail label="Poznámka" className="whitespace-pre-line [overflow-wrap:anywhere]">
                  {current.invite.note}
                </Detail>
              )}
              <Detail label="Pripomenuté">
                {current.invite.remindedAt ? formatShort(current.invite.remindedAt) : <span className="text-muted-foreground">Nie</span>}
              </Detail>
            </DetailList>
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" onClick={() => setMode("edit")}>
                <Icon name="edit" data-icon="inline-start" />
                Upraviť
              </Button>
              {current.status === "waiting" && !current.invite.potential && (
                <Button type="button" variant="outline" onClick={() => setMode("remind")}>
                  <Icon name="bell" data-icon="inline-start" />
                  Pripomenúť
                </Button>
              )}
              <MoveInvite key={current.invite.updatedAt} invite={current.invite} />
              <ConfirmDelete
                id={current.invite.id}
                what={`pozvánku ${current.invite.household}`}
                action={removeInvite}
                initial={initialInviteState}
                onDone={close}
              />
            </div>
          </div>
        ) : null}
      </Drawer>
    </>
  );
}

/** The reminder: a ready message to copy, or to open in SMS or e-mail, then mark as sent. */
function Reminder({ invite, text, onBack }: { invite: Invite; text: string; onBack: () => void }) {
  const [draft, setDraft] = useState(text);
  const [copied, setCopied] = useState(false);
  const [state, mark, pending] = useActionState(toggleReminded, initialInviteState);
  const phone = phoneDigits(invite.contact);
  const email = isEmail(invite.contact) ? invite.contact : null;

  return (
    <FieldGroup>
      <Field>
        <FieldLabel htmlFor="remind-text">Správa</FieldLabel>
        <Textarea id="remind-text" rows={6} className="min-h-40" value={draft} onChange={(e) => setDraft(e.target.value)} />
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
