"use client";

import { useMemo, useState } from "react";
import { removeAnswer } from "@/app/admin/actions";
import { initialAdminState } from "@/lib/admin";
import { canSettle, fold, hasDietNote, looksLikeAllergy, looseAnswers, reviewAnswers, reviewKey, settledWithoutInvite, type Guests, type Invite, type Person, type Review, type StoredAnswer } from "@/lib/records";
import { AnswerEditor } from "./AnswerEditor";
import { AssignInvite } from "./AssignInvite";
import { InviteEditor } from "./InviteForms";
import { AddToInvite, FitBadge, InvitePicker, ReviewQueue } from "./Matching";
import { ConfirmDelete } from "./ConfirmDelete";
import { CountPerson, KeepAnswer, SettleReview } from "./Outcomes";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dash, Detail, DetailList, EmptyState, FilterChips, RowCard, RowCardFooter, RowCards, RowMeta, SearchBox, Sub, TableCard, Toolbar, ToolbarEnd } from "./DataTable";
import { ActionBar, Drawer } from "./Drawer";
import { ago, formatShort, plural } from "./format";
import { formatStamp } from "@/lib/format";
import { Icon } from "./Icon";
import { Named } from "./Initials";
import { Notice } from "./PageHead";
import { describeReview, FLAG, MATCH_LABEL } from "./review";
import { SortHeader, SortSelect, type Sort } from "./SortHeader";

type Filter = "all" | "review" | "yes" | "no" | "diet" | "kids" | "stay" | "note" | "unlinked";
type Key = "name" | "guests" | "submitted";

interface Props {
  answers: StoredAnswer[];
  invites: Invite[];
  guests: Guests;
  /** Open this answer (from ?id=) or a new one (?nova=1) on load. */
  initialOpen: string | null;
  initialFilter?: Filter;
}

const kidsOf = (a: StoredAnswer) => a.kids.filter(Boolean).length;
const STAY_LABEL = { yes: "Áno, nezáväzne", no: "Nie", "": "Neodpovedali" } as const;
const SORTS: { key: Key; dir: Sort<Key>["dir"]; label: string }[] = [
  { key: "submitted", dir: "desc", label: "Najnovšie" },
  { key: "submitted", dir: "asc", label: "Najstaršie" },
  { key: "name", dir: "asc", label: "Meno A – Ž" },
  { key: "name", dir: "desc", label: "Meno Ž – A" },
  { key: "guests", dir: "desc", label: "Najviac hostí" },
  { key: "guests", dir: "asc", label: "Najmenej hostí" },
];

export function AnswersTable({ answers, invites, guests, initialOpen, initialFilter = "all" }: Props) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>(initialFilter);
  const [sort, setSort] = useState<Sort<Key>>({ key: "submitted", dir: "desc" });
  const [open, setOpen] = useState<string | null>(initialOpen);
  const [editing, setEditing] = useState(initialOpen === "new");
  /** An answer whose new invitation is being written in the drawer. */
  const [newInviteFor, setNewInviteFor] = useState<StoredAnswer | null>(null);
  /** A form in the drawer has unsaved edits: a stray tap or swipe mustn't close it. */
  const [dirty, setDirty] = useState(false);
  const inviteById = useMemo(() => new Map(invites.map((i) => [i.id, i])), [invites]);
  const answerById = useMemo(() => new Map(answers.map((a) => [a.id, a])), [answers]);
  const { inviteOf, how, suggestions, counted, superseded } = guests;
  // Without an invitation and still to look at (a no noted „len na vedomie“ is not).
  const loose = useMemo(() => new Set(looseAnswers(answers, guests).map((a) => a.id)), [answers, guests]);

  const groups = useMemo(() => [...new Set(invites.map((i) => i.group).filter(Boolean))].sort((a, b) => a.localeCompare(b, "sk")), [invites]);
  // Answer id → its people as counted, with where each stands against the invitation.
  const peopleOf = useMemo(() => {
    const m = new Map<string, Person[]>();
    for (const p of [...guests.people, ...guests.pending, ...guests.dropped]) m.set(p.answerId, [...(m.get(p.answerId) ?? []), p]);
    return m;
  }, [guests.people, guests.pending, guests.dropped]);
  // Answer id → the reviews that concern it.
  const reviewsOf = useMemo(() => {
    const m = new Map<string, Review[]>();
    for (const r of guests.reviews) for (const id of reviewAnswers(r)) m.set(id, [...(m.get(id) ?? []), r]);
    return m;
  }, [guests.reviews]);
  // Settled reviews no invitation lists, so „Vrátiť na kontrolu“ lives in the answer's details.
  const settledOf = useMemo(() => settledWithoutInvite(guests), [guests]);

  const filters: { id: Filter; label: string; test: (a: StoredAnswer) => boolean }[] = [
    { id: "all", label: "Všetky", test: () => true },
    ...(guests.reviews.length ? [{ id: "review" as const, label: "Na kontrolu", test: (a: StoredAnswer) => reviewsOf.has(a.id) }] : []),
    { id: "yes", label: "Prídu", test: (a) => a.attending },
    { id: "no", label: "Neprídu", test: (a) => !a.attending },
    { id: "diet", label: "Strava", test: hasDietNote },
    { id: "kids", label: "S deťmi", test: (a) => a.attending && kidsOf(a) > 0 },
    { id: "stay", label: "Penzión", test: (a) => a.attending && a.stay === "yes" },
    { id: "note", label: "S odkazom", test: (a) => a.message !== "" },
    ...(invites.length ? [{ id: "unlinked" as const, label: "Bez pozvánky", test: (a: StoredAnswer) => loose.has(a.id) }] : []),
  ];
  const activeFilter = filters.some((f) => f.id === filter) ? filter : "all";

  const visible = useMemo(() => {
    const f = filters.find((x) => x.id === activeFilter)?.test ?? (() => true);
    const q = fold(query);
    const rows = answers.filter(
      (a) =>
        f(a) &&
        (!q || fold(`${a.name} ${a.party.join(" ")} ${a.dietary} ${a.message} ${inviteById.get(inviteOf[a.id])?.household ?? ""}`).includes(q)),
    );
    const dir = sort.dir === "asc" ? 1 : -1;
    return rows.sort((a, b) => {
      if (sort.key === "name") return dir * a.name.localeCompare(b.name, "sk");
      if (sort.key === "guests") return dir * ((a.attending ? a.guests : -1) - (b.attending ? b.guests : -1));
      return dir * a.submittedAt.localeCompare(b.submittedAt);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [answers, activeFilter, query, sort, inviteOf, inviteById, reviewsOf, loose]);

  const current = open && open !== "new" ? answerById.get(open) : undefined;
  const close = () => {
    setDirty(false);
    setOpen(null);
    setEditing(false);
    setNewInviteFor(null);
  };
  const openAnswer = (id: string) => {
    setNewInviteFor(null);
    setEditing(false);
    setOpen(id);
  };
  const startInvite = (a: StoredAnswer) => {
    setEditing(false);
    setOpen(a.id);
    setNewInviteFor(a);
  };

  return (
    <>
      <ReviewQueue answers={answers} invites={invites} guests={guests} onOpenAnswer={openAnswer} onNewInvite={startInvite} />
      {/* Phones: search with the two buttons on one line, the chips swiping on the next, both kept under the top bar. */}
      <Toolbar sticky>
        <SearchBox placeholder="Hľadať meno, stravu, odkaz…" value={query} onChange={setQuery} className="max-md:w-auto max-md:min-w-0 max-md:flex-1" />
        <FilterChips
          label="Filter"
          value={activeFilter}
          onChange={setFilter}
          className="max-md:order-last"
          options={filters.map((f) => ({ id: f.id, label: f.label, count: answers.filter(f.test).length, alert: f.id === "review" }))}
        />
        <ToolbarEnd className="max-md:w-auto max-md:flex-nowrap">
          <Button variant="outline" asChild className="max-md:hidden">
            <a href="/admin/export/odpovede" download>
              <Icon name="download" data-icon="inline-start" />
              CSV
            </a>
          </Button>
          <Button variant="outline" size="icon" asChild className="md:hidden print:hidden">
            <a href="/admin/export/odpovede" download aria-label="Stiahnuť odpovede ako CSV">
              <Icon name="download" />
            </a>
          </Button>
          <Button type="button" onClick={() => (setOpen("new"), setEditing(true))}>
            <Icon name="plus" data-icon="inline-start" />
            Pridať<span className="max-md:sr-only"> odpoveď</span>
          </Button>
        </ToolbarEnd>
      </Toolbar>
      {answers.length > 0 && (
        <SortSelect sort={sort} onSort={setSort} options={SORTS}>
          {visible.length === answers.length
            ? `${answers.length} ${plural(answers.length, ["odpoveď", "odpovede", "odpovedí"])}`
            : `${visible.length} z ${answers.length}`}
        </SortSelect>
      )}

      {/* phone:, not max-md:, so the table still prints: paper is narrower than md. */}
      <TableCard className="phone:hidden">
        <TableCaption className="sr-only">
          Odpovede hostí, {visible.length} z {answers.length}
        </TableCaption>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <SortHeader label="Meno" k="name" sort={sort} onSort={setSort} />
            <TableHead scope="col">Účasť</TableHead>
            <SortHeader label="Hostia" k="guests" sort={sort} onSort={setSort} num />
            {invites.length > 0 && <TableHead scope="col">Pozvánka</TableHead>}
            <TableHead scope="col">Strava a alergie</TableHead>
            <TableHead scope="col">Odkaz</TableHead>
            <SortHeader label="Prijaté" k="submitted" sort={sort} onSort={setSort} />
          </TableRow>
        </TableHeader>
        <TableBody>
          {visible.map((a) => {
            const kids = kidsOf(a);
            const flags = reviewsOf.get(a.id) ?? [];
            const linked = inviteOf[a.id] ? inviteById.get(inviteOf[a.id]) : undefined;
            const best = suggestions[a.id]?.[0];
            const bestInvite = best ? inviteById.get(best.inviteId) : undefined;
            const waiting = peopleOf.get(a.id)?.filter((p) => p.pending).length ?? 0;
            const replaced = a.id in superseded;
            const repeated = a.attending && !replaced && counted[a.id] + waiting < a.guests;
            return (
              <TableRow
                key={a.id}
                onClick={() => openAnswer(a.id)}
                data-state={open === a.id ? "selected" : undefined}
                aria-selected={open === a.id || undefined}
                className="cursor-pointer"
              >
                <TableHead scope="row" className="h-auto min-w-44 py-2.5 font-semibold whitespace-normal">
                  <Named name={a.name} tone={a.attending ? "coming" : "declined"}>
                    <button type="button" className="text-left hover:underline" onClick={(e) => (e.stopPropagation(), openAnswer(a.id))}>
                      {a.name}
                    </button>
                    {a.attending && a.party.length > 1 && (
                      <Sub>
                        s{" "}
                        {a.party.slice(1).map((n, i) => {
                          const person = peopleOf.get(a.id)?.find((x) => x.name === n);
                          return (
                            <span key={i}>
                              {i > 0 && ", "}
                              {person?.dropped === "excluded" ? (
                                <s>{n}</s>
                              ) : person?.dropped === "elsewhere" ? (
                                `${n} (ráta sa inde)`
                              ) : person?.fit === "extra" ? (
                                <strong className="font-semibold text-foreground">{n} (navyše)</strong>
                              ) : (
                                n
                              )}
                            </span>
                          );
                        })}
                      </Sub>
                    )}
                    {replaced && (
                      <span className="mt-1.5 flex flex-wrap gap-1">
                        <Badge variant="outline">{superseded[a.id] ? "Nahradená novšou" : "Odložená"}</Badge>
                      </span>
                    )}
                    {flags.length > 0 && (
                      <span className="mt-1.5 flex flex-wrap gap-1">
                        {[...new Set(flags.map((r) => r.kind))].map((k) => (
                          <Badge key={k} variant="review">
                            {FLAG[k]}
                          </Badge>
                        ))}
                      </span>
                    )}
                  </Named>
                </TableHead>
                <TableCell data-label="Účasť">
                  <Badge variant={a.attending ? "coming" : "declined"}>{a.attending ? "Príde" : "Nepríde"}</Badge>
                </TableCell>
                <TableCell className="text-right tabular-nums" data-label="Hostia" data-empty={!a.attending || undefined}>
                  {a.attending ? (
                    <>
                      {a.guests}
                      {kids > 0 && (
                        <Sub>
                          {kids} {plural(kids, ["dieťa", "deti", "detí"])}
                        </Sub>
                      )}
                      {repeated && <Sub>rátame {counted[a.id]}</Sub>}
                      {replaced && <Sub>nerátame</Sub>}
                      {waiting > 0 && <Sub className="font-medium text-foreground">{waiting} čaká na potvrdenie</Sub>}
                    </>
                  ) : (
                    <Dash />
                  )}
                </TableCell>
                {invites.length > 0 && (
                  <TableCell data-label="Pozvánka" data-wide="" className="whitespace-normal">
                    {linked ? (
                      <>
                        {linked.household}
                        <Sub>{how[a.id] === "manual" ? "priradená ručne" : "podľa mena"}</Sub>
                      </>
                    ) : bestInvite && best ? (
                      <span className="flex flex-col items-start gap-1">
                        <span className="font-semibold text-destructive">Nepriradená</span>
                        <Sub className="mt-0">
                          Možno {bestInvite.household} · {MATCH_LABEL[best.kind]}
                        </Sub>
                        <AssignInvite
                          answerId={a.id}
                          inviteId={bestInvite.id}
                          label="Priradiť"
                          hint={`k pozvánke ${bestInvite.household}`}
                          done={`Priradené k pozvánke ${bestInvite.household}`}
                        />
                      </span>
                    ) : (
                      <span className="font-semibold text-destructive">Nepriradená</span>
                    )}
                  </TableCell>
                )}
                <TableCell
                  className="max-w-[30ch] min-w-[16ch] whitespace-normal"
                  data-label="Strava"
                  data-wide=""
                  data-empty={!a.dietary || undefined}
                >
                  {a.dietary ? <span className="line-clamp-2 whitespace-pre-line [overflow-wrap:anywhere]">{a.dietary}</span> : <Dash />}
                </TableCell>
                <TableCell
                  className="max-w-[30ch] min-w-[16ch] whitespace-normal"
                  data-label="Odkaz"
                  data-wide=""
                  data-empty={!a.message || undefined}
                >
                  {a.message ? <span className="line-clamp-2 [overflow-wrap:anywhere]">{a.message}</span> : <Dash />}
                </TableCell>
                <TableCell className="text-muted-foreground" data-label="Prijaté">
                  <span className="inline-flex items-center gap-1.5">
                    <span title={formatStamp(a.submittedAt)}>{formatShort(a.submittedAt)}</span>
                    {a.sheetPending && (
                      <span className="size-2 rounded-full bg-waiting" title="Čaká na zápis do tabuľky Google">
                        <span className="sr-only">Čaká na zápis do tabuľky Google</span>
                      </span>
                    )}
                  </span>
                  {a.source === "admin" && <Sub>ručne</Sub>}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </TableCard>
      <RowCards label={`Odpovede hostí, ${visible.length} z ${answers.length}`}>
        {visible.map((a) => {
          const kids = kidsOf(a);
          const flags = [...new Set((reviewsOf.get(a.id) ?? []).map((r) => r.kind))];
          const linked = inviteOf[a.id] ? inviteById.get(inviteOf[a.id]) : undefined;
          const best = suggestions[a.id]?.[0];
          const bestInvite = best ? inviteById.get(best.inviteId) : undefined;
          const waiting = peopleOf.get(a.id)?.filter((p) => p.pending).length ?? 0;
          const replaced = a.id in superseded;
          const repeated = a.attending && !replaced && counted[a.id] + waiting < a.guests;
          return (
            <RowCard
              key={a.id}
              name={a.name}
              tone={a.attending ? "coming" : "declined"}
              onOpen={() => openAnswer(a.id)}
              badge={<Badge variant={a.attending ? "coming" : "declined"}>{a.attending ? "Príde" : "Nepríde"}</Badge>}
              footer={
                invites.length > 0 &&
                !linked &&
                bestInvite &&
                best && (
                  <RowCardFooter
                    action={
                      <AssignInvite
                        answerId={a.id}
                        inviteId={bestInvite.id}
                        label="Priradiť"
                        hint={`k pozvánke ${bestInvite.household}`}
                        done={`Priradené k pozvánke ${bestInvite.household}`}
                      />
                    }
                  >
                    Možno <span className="font-medium text-foreground">{bestInvite.household}</span> · {MATCH_LABEL[best.kind]}
                  </RowCardFooter>
                )
              }
            >
              {a.attending && a.party.length > 1 && (
                <p className="-mt-1 line-clamp-2 text-[0.8125rem] text-muted-foreground">
                  s{" "}
                  {a.party.slice(1).map((n, i) => {
                    const person = peopleOf.get(a.id)?.find((x) => x.name === n);
                    return (
                      <span key={i}>
                        {i > 0 && ", "}
                        {person?.dropped === "excluded" ? (
                          <s>{n}</s>
                        ) : person?.dropped === "elsewhere" ? (
                          `${n} (ráta sa inde)`
                        ) : person?.fit === "extra" ? (
                          <strong className="font-semibold text-foreground">{n} (navyše)</strong>
                        ) : (
                          n
                        )}
                      </span>
                    );
                  })}
                </p>
              )}
              <RowMeta>
                {a.attending && (
                  <span className="font-medium text-foreground tabular-nums">
                    {a.guests} {plural(a.guests, ["hosť", "hostia", "hostí"])}
                    {kids > 0 && <span className="font-normal text-muted-foreground">{` · ${kids} ${plural(kids, ["dieťa", "deti", "detí"])}`}</span>}
                  </span>
                )}
                {invites.length > 0 &&
                  (linked ? (
                    <span className="inline-flex min-w-0 items-center gap-1">
                      <Icon name="invites" className="size-3.5 shrink-0" />
                      <span className="sr-only">Pozvánka </span>
                      {linked.household}
                    </span>
                  ) : (
                    <span className="font-semibold text-destructive">Bez pozvánky</span>
                  ))}
                <span className="inline-flex items-center gap-1.5 tabular-nums">
                  <span title={formatStamp(a.submittedAt)}>{formatShort(a.submittedAt)}</span>
                  {a.source === "admin" && <span>· ručne</span>}
                  {a.sheetPending && (
                    <span className="size-2 rounded-full bg-waiting" title="Čaká na zápis do tabuľky Google">
                      <span className="sr-only">Čaká na zápis do tabuľky Google</span>
                    </span>
                  )}
                </span>
              </RowMeta>
              {replaced && <p className="text-xs font-medium">{superseded[a.id] ? "Nahradená novšou odpoveďou" : "Odložená"} · nerátame</p>}
              {(repeated || waiting > 0) && (
                <p className="text-xs font-medium">
                  {repeated && `Rátame ${counted[a.id]}`}
                  {repeated && waiting > 0 && " · "}
                  {waiting > 0 && `${waiting} čaká na potvrdenie`}
                </p>
              )}
              {flags.length > 0 && (
                <span className="flex flex-wrap gap-1">
                  {flags.map((k) => (
                    <Badge key={k} variant="review">
                      {FLAG[k]}
                    </Badge>
                  ))}
                </span>
              )}
              {(a.dietary || a.message) && (
                <div className="mt-0.5 flex flex-col gap-1 rounded-md bg-muted/60 px-2.5 py-2 text-xs">
                  {a.dietary && (
                    <p className="line-clamp-2 [overflow-wrap:anywhere]">
                      <span className="font-semibold">Strava: </span>
                      {a.dietary}
                    </p>
                  )}
                  {a.message && (
                    <p className="line-clamp-2 text-muted-foreground [overflow-wrap:anywhere]">
                      <span className="font-semibold text-foreground">Odkaz: </span>
                      {a.message}
                    </p>
                  )}
                </div>
              )}
            </RowCard>
          );
        })}
      </RowCards>
      {answers.length === 0 ? (
        <EmptyState title="Zatiaľ žiadne odpovede">
          Keď hostia odpovedia cez formulár na webe, objavia sa tu aj v tabuľke Google. Odpovede po telefóne pridajte tlačidlom „Pridať odpoveď“.
        </EmptyState>
      ) : visible.length === 0 ? (
        <EmptyState
          action={
            <Button variant="outline" onClick={() => (setQuery(""), setFilter("all"))}>
              Zrušiť filter
            </Button>
          }
        >
          Tomuto hľadaniu nič nezodpovedá.
        </EmptyState>
      ) : null}

      <Drawer
        open={open !== null && (open === "new" || current !== undefined)}
        onClose={close}
        keep={dirty}
        title={open === "new" ? "Nová odpoveď" : newInviteFor ? "Nová pozvánka" : (current?.name ?? "")}
        sub={
          open === "new"
            ? "Pre hostí, ktorí odpovedali telefonicky alebo osobne."
            : newInviteFor
              ? `Z odpovede ${newInviteFor.name}`
              : current && `${current.source === "admin" ? "Pridané ručne" : "Z webu"} · ${formatStamp(current.submittedAt)}`
        }
      >
        {/* Keyed by what the drawer shows, so switching to a form (and back) fades instead of jumping. */}
        <div key={newInviteFor ? "invite" : open === "new" ? "new" : editing ? "edit" : "view"} className="adm-fade">
          {newInviteFor ? (
            <InviteEditor key={newInviteFor.id} fromAnswer={newInviteFor} groups={groups} onDone={() => setNewInviteFor(null)} onDirty={setDirty} />
          ) : open === "new" ? (
            <AnswerEditor invites={invites} onDone={close} onDirty={setDirty} />
          ) : current && editing ? (
            <AnswerEditor key={current.id} answer={current} invites={invites} inviteId={inviteOf[current.id]} onDone={() => setEditing(false)} onDirty={setDirty} />
          ) : current ? (
            <div className="flex flex-col gap-5">
              {current.id in superseded && (
                <Notice tone="info">
                  {superseded[current.id] ? (
                    <>
                      <strong>Nahradená novšou.</strong> Od toho istého hosťa prišla na tú istú pozvánku novšia odpoveď (
                      {ago(answerById.get(superseded[current.id])?.submittedAt ?? "")}). Z tejto už nerátame nikoho.
                    </>
                  ) : (
                    <>
                      <strong>Odložená.</strong> Pri pozvánke ste ponechali inú odpoveď. Z tejto nerátame nikoho.
                    </>
                  )}{" "}
                  Ak má platiť aj táto, vráťte ju.
                  <div className="mt-2 flex">
                    <KeepAnswer answerId={current.id} hint={current.name} />
                  </div>
                </Notice>
              )}
              {(reviewsOf.get(current.id) ?? []).map((r) => {
                const t = describeReview(r, answerById, inviteById);
                return (
                  <Notice key={t.key} tone="review">
                    <strong>{FLAG[r.kind]}.</strong> {t.detail}
                    {r.kind === "duplicate" &&
                      r.answerIds.length > 1 &&
                      (r.answerIds[0] === current.id ? " Táto je novšia, rátame ju." : " Táto je staršia, z nej nerátame tých, ktorí sú v novšej.")}
                    {canSettle(r, answerById) && (
                      <div className="mt-2 flex">
                        <SettleReview
                          reviewKey={reviewKey(r)}
                          label={r.kind === "unlinked" ? "Nie je na zozname, len na vedomie" : undefined}
                          hint={current.name}
                        />
                      </div>
                    )}
                  </Notice>
                );
              })}
              {(settledOf.get(current.id) ?? []).map((r) => (
                <div key={reviewKey(r)} className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                  <Icon name="checkCircle" className="size-4 text-coming" />
                  {r.kind === "unlinked" ? "Len na vedomie: nie je na zozname" : `Vyriešené: ${FLAG[r.kind]}`}
                  <SettleReview reviewKey={reviewKey(r)} undo hint={`${FLAG[r.kind]}, ${current.name}`} />
                </div>
              ))}
              <DetailList>
                <Detail label="Účasť">
                  <Badge variant={current.attending ? "coming" : "declined"}>{current.attending ? "Príde" : "Nepríde"}</Badge>
                </Detail>
                {current.attending && (
                  <Detail
                    label={
                      <>
                        Hostia ({current.guests}
                        {kidsOf(current) > 0 && `, z toho ${kidsOf(current)} ${plural(kidsOf(current), ["dieťa", "deti", "detí"])}`})
                      </>
                    }
                  >
                    <ol className="flex flex-col divide-y divide-border">
                      {current.party.map((n, i) => {
                        const diet = current.diets[i] || (i === 0 && !current.diets.some(Boolean) ? current.dietary : "");
                        const person = peopleOf.get(current.id)?.find((x) => x.name === n);
                        const linkedTo = inviteOf[current.id];
                        const left = person?.dropped === "excluded";
                        return (
                          <li key={i} className="flex flex-col gap-0.5 py-2 first:pt-0 last:pb-0">
                            <span className="flex flex-wrap items-center gap-1.5 font-semibold">
                              {left ? <s className="text-muted-foreground">{n}</s> : n}
                              {current.kids[i] && <Badge variant="info">dieťa</Badge>}
                              {person && <FitBadge person={person} invites={inviteById} />}
                            </span>
                            {diet ? (
                              <span className="flex flex-wrap items-center gap-1.5 [overflow-wrap:anywhere]">
                                {looksLikeAllergy(diet) && <Badge variant="declined">alergén</Badge>}
                                {diet}
                              </span>
                            ) : (
                              <span className="text-muted-foreground">bez obmedzení</span>
                            )}
                            {person?.pending && linkedTo && (
                              <span className="flex flex-wrap items-center gap-2 py-1">
                                <span className="text-xs text-muted-foreground">
                                  {person.pending === "invite"
                                    ? "Zatiaľ nepozvaný hosť. Zaráta sa, keď pozvánku presuniete medzi aktívne."
                                    : "Na potenciálnom mieste pozvánky, bez mena. Zaráta sa po potvrdení."}
                                </span>
                                {person.pending === "place" && (
                                  <AddToInvite inviteId={linkedTo} names={[n]} grow={false} confirm label="Potvrdiť" hint={n} variant="default" />
                                )}
                              </span>
                            )}
                            {person && !person.pending && !person.dropped && linkedTo && (person.fit === "extra" || person.fit === "slot") && (
                              <span className="flex flex-wrap items-center gap-2 py-1">
                                <span className="text-xs text-muted-foreground">
                                  {person.fit === "extra" ? "Pozvánka s týmto hosťom nepočíta." : "Na voľnom mieste pozvánky, bez mena."}
                                </span>
                                <AddToInvite
                                  inviteId={linkedTo}
                                  names={[n]}
                                  grow={person.fit === "extra"}
                                  label={person.fit === "extra" ? "Pridať na pozvánku" : "Doplniť meno na pozvánku"}
                                  hint={n}
                                  variant={person.fit === "extra" ? "outline" : "ghost"}
                                />
                              </span>
                            )}
                            {/* Not replaced: a replaced answer counts nobody anyway. */}
                            {person && person.dropped !== "elsewhere" && !(current.id in superseded) && (
                              <div className="flex">
                                <CountPerson answerId={current.id} name={n} counted={!left} />
                              </div>
                            )}
                          </li>
                        );
                      })}
                    </ol>
                  </Detail>
                )}
                {current.attending && (
                  <Detail label="Záujem o penzión">
                    {current.stay ? STAY_LABEL[current.stay] : <span className="text-muted-foreground">{STAY_LABEL[""]}</span>}
                  </Detail>
                )}
                <Detail label="Odkaz" className="whitespace-pre-line [overflow-wrap:anywhere]">
                  {current.message || <span className="text-muted-foreground">Bez odkazu</span>}
                </Detail>
                {invites.length > 0 && (
                  <Detail label="Pozvánka">
                    {inviteOf[current.id] ? (
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span>
                          {inviteById.get(inviteOf[current.id])?.household}{" "}
                          <span className="text-muted-foreground">({how[current.id] === "manual" ? "priradená ručne" : "podľa mena"})</span>
                        </span>
                        {how[current.id] === "manual" && <AssignInvite answerId={current.id} inviteId={null} label="Zrušiť priradenie" quiet />}
                      </div>
                    ) : (
                      <span className="text-muted-foreground">Nepriradená</span>
                    )}
                    {!inviteOf[current.id] && (suggestions[current.id]?.length ?? 0) > 0 && (
                      <ul className="mt-2.5 flex flex-col gap-1.5" aria-label="Možné pozvánky">
                        {suggestions[current.id].map((s) => {
                          const inv = inviteById.get(s.inviteId);
                          if (!inv) return null;
                          return (
                            <li
                              key={s.inviteId}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-highlight px-3 py-2 ring-1 ring-border"
                            >
                              <span className="min-w-0">
                                <strong className="font-semibold">{inv.household}</strong>
                                <Sub>
                                  {MATCH_LABEL[s.kind]}: {s.typed} ≈ {s.listed}
                                  {guests.invites[s.inviteId]?.status === "waiting" ? " · zatiaľ bez odpovede" : " · už má odpoveď"}
                                </Sub>
                              </span>
                              <AssignInvite
                                answerId={current.id}
                                inviteId={inv.id}
                                label="Priradiť"
                                hint={`k pozvánke ${inv.household}`}
                                done={`Priradené k pozvánke ${inv.household}`}
                              />
                            </li>
                          );
                        })}
                      </ul>
                    )}
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      <InvitePicker
                        answerId={current.id}
                        invites={invites}
                        guests={guests}
                        current={inviteOf[current.id]}
                        label={inviteOf[current.id] ? "Zmeniť pozvánku" : "Vybrať pozvánku"}
                        variant={inviteOf[current.id] ? "ghost" : "outline"}
                      />
                      {!inviteOf[current.id] && (
                        <Button type="button" variant="ghost" onClick={() => startInvite(current)}>
                          <Icon name="mailAdd" data-icon="inline-start" />
                          Nová pozvánka
                        </Button>
                      )}
                    </div>
                  </Detail>
                )}
                {current.updatedAt && current.updatedAt !== current.submittedAt && <Detail label="Upravené">{formatStamp(current.updatedAt)}</Detail>}
                {/* The list shows this only as a dot with a hover title; here it's said in words. */}
                {current.sheetPending && (
                  <Detail label="Tabuľka Google">
                    <span className="inline-flex items-center gap-1.5">
                      <span aria-hidden="true" className="size-2 rounded-full bg-waiting" />
                      Čaká na zápis
                    </span>
                  </Detail>
                )}
              </DetailList>
              <ActionBar>
                <ActionBar.Danger>
                  <ConfirmDelete id={current.id} what={`odpoveď ${current.name}`} action={removeAnswer} initial={initialAdminState} onDone={close} />
                </ActionBar.Danger>
                <Button type="button" onClick={() => setEditing(true)}>
                  <Icon name="edit" data-icon="inline-start" />
                  Upraviť
                </Button>
              </ActionBar>
            </div>
          ) : null}
        </div>
      </Drawer>
    </>
  );
}
