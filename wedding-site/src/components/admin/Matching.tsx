"use client";

// Linking answers to invitations by hand: pick any invitation, put people who
// came along on one, and the „Na potvrdenie“ list of everything the names
// could not settle alone.
import { startTransition, useActionState, useId, useMemo, useRef, useState } from "react";
import { addToInvite, assignInvite } from "@/app/admin/actions";
import { initialAdminState, initialInviteState, type AdminFormState, type InviteFormState } from "@/lib/admin";
import { canSettle, fold, reviewKey, type Guests, type Invite, type Person, type Review, type StoredAnswer } from "@/lib/records";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "cn";
import { useIsMobile } from "@/hooks/use-mobile";
import { Drawer } from "./Drawer";
import { CountPerson, SettleReview } from "./Outcomes";
import { MoveInvite } from "./Potential";
import { ago, ofPlaces, plural, things } from "./format";
import { Icon } from "./Icon";
import { IconTile, Panel } from "./PageHead";
import { toast } from "./Toast";
import { describeReview, FLAG, MATCH_LABEL } from "./review";

const people = (n: number) => `${n} ${plural(n, ["osoba", "osoby", "osôb"])}`;

/**
 * Any invitation for an answer, searched by household or name. Choosing one
 * assigns it at once; the page refreshes with the new counts. A popover with the
 * keyboard on wide screens; on phones a sheet over the current one, with roomy rows
 * and no keyboard until the search field is tapped, since the list itself is often enough.
 */
export function InvitePicker({
  answerId,
  invites,
  guests,
  current,
  label = "Vybrať pozvánku",
  variant = "outline",
}: {
  answerId: string;
  invites: Invite[];
  guests: Guests;
  /** The invitation the answer has now, marked in the list. */
  current?: string | null;
  label?: string;
  variant?: "outline" | "ghost" | "secondary";
}) {
  const phone = useIsMobile();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [state, dispatch, pending] = useActionState(async (prev: AdminFormState, form: FormData) => {
    const r = await assignInvite(prev, form);
    const household = invites.find((i) => i.id === form.get("invite"))?.household;
    if (r.status === "saved") toast(household ? `Priradené k pozvánke ${household}` : "Priradené");
    return r;
  }, initialAdminState);
  const listId = useId();
  const listRef = useRef<HTMLUListElement>(null);

  const found = useMemo(() => {
    const q = fold(query);
    return invites
      .filter((i) => !q || fold(`${i.household} ${i.members.join(" ")} ${i.group}`).includes(q))
      .sort((a, b) => a.household.localeCompare(b.household, "sk"))
      .slice(0, 50);
  }, [invites, query]);

  const show = (o: boolean) => {
    setOpen(o);
    if (o) {
      setQuery("");
      setActive(0);
    }
  };
  const choose = (inv: Invite) => {
    const form = new FormData();
    form.set("id", answerId);
    form.set("invite", inv.id);
    setOpen(false);
    startTransition(() => dispatch(form));
  };

  const move = (by: number) => {
    const next = Math.max(0, Math.min(found.length - 1, active + by));
    setActive(next);
    listRef.current?.querySelector<HTMLElement>(`[data-index="${next}"]`)?.scrollIntoView({ block: "nearest" });
  };

  const trigger = (
    // asChild hands the button the trigger's data-slot, so the phone's 44px rule needs saying here.
    <Button type="button" variant={variant} className="max-md:min-h-11" disabled={pending} aria-busy={pending || undefined} onClick={phone ? () => show(true) : undefined}>
      <Icon name="link" data-icon="inline-start" />
      {pending ? "Ukladám…" : label}
    </Button>
  );
  const fact = (inv: Invite) => {
    const st = guests.invites[inv.id];
    return inv.id === current ? <Badge variant="info">teraz</Badge> : st?.status === "waiting" ? people(inv.expected) : `${st?.coming ?? 0}/${inv.expected}`;
  };

  return (
    <span className="inline-flex flex-col gap-1">
      {phone ? (
        <>
          {trigger}
          <Drawer open={open} onClose={() => setOpen(false)} title="Vybrať pozvánku">
            <div className="flex flex-col gap-3">
              <Input
                type="search"
                enterKeyHint="search"
                aria-label="Hľadať pozvánku"
                placeholder="Hľadať domácnosť alebo meno…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && e.currentTarget.blur()}
              />
              <ul aria-label="Pozvánky" className="-mx-2 flex flex-col">
                {found.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted-foreground">Nič sa nenašlo.</li>}
                {found.map((inv) => (
                  <li key={inv.id}>
                    <button
                      type="button"
                      onClick={() => choose(inv)}
                      aria-current={inv.id === current || undefined}
                      className="adm-press-row flex min-h-12 w-full items-center justify-between gap-3 rounded-md px-2 py-2 text-left active:bg-muted"
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold">{inv.household}</span>
                        {inv.members.length > 0 && <span className="block truncate text-xs text-muted-foreground">{inv.members.join(", ")}</span>}
                      </span>
                      <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{fact(inv)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </Drawer>
        </>
      ) : (
        // Modal: inside the drawer the Sheet's scroll lock would otherwise swallow the list's wheel and touch scrolling.
        <Popover modal open={open} onOpenChange={show}>
          <PopoverTrigger asChild>{trigger}</PopoverTrigger>
          <PopoverContent align="start" className="w-80 gap-0 p-0">
            <div className="border-b p-2">
              <Input
                autoFocus
                role="combobox"
                aria-expanded="true"
                aria-controls={listId}
                aria-autocomplete="list"
                aria-activedescendant={found[active] ? `${listId}-${active}` : undefined}
                aria-label="Hľadať pozvánku"
                placeholder="Hľadať domácnosť alebo meno…"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActive(0);
                }}
                onKeyDown={(e) => {
                  const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
                  if (step) {
                    e.preventDefault();
                    move(step);
                  } else if (e.key === "Enter" && found[active]) {
                    e.preventDefault();
                    choose(found[active]);
                  }
                }}
              />
            </div>
            <ul ref={listRef} id={listId} role="listbox" aria-label="Pozvánky" className="max-h-72 overflow-y-auto overscroll-contain p-1">
              {found.length === 0 && <li className="px-3 py-6 text-center text-xs text-muted-foreground">Nič sa nenašlo.</li>}
              {found.map((inv, i) => (
                <li
                  key={inv.id}
                  id={`${listId}-${i}`}
                  data-index={i}
                  role="option"
                  aria-selected={i === active}
                  onMouseMove={() => setActive(i)}
                  onClick={() => choose(inv)}
                  className={cn("flex cursor-pointer items-start justify-between gap-3 rounded-md px-2.5 py-2 text-xs", i === active && "bg-muted")}
                >
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{inv.household}</span>
                    {inv.members.length > 0 && <span className="block truncate text-muted-foreground">{inv.members.join(", ")}</span>}
                  </span>
                  <span className="shrink-0 text-muted-foreground tabular-nums">{fact(inv)}</span>
                </li>
              ))}
            </ul>
          </PopoverContent>
        </Popover>
      )}
      {state.status === "error" && <FieldError>{state.message}</FieldError>}
    </span>
  );
}

/**
 * Puts one or more people on an invitation. `grow`: they were beyond its places,
 * so it is now for that many more people.
 */
export function AddToInvite({
  inviteId,
  names,
  grow,
  label,
  hint,
  variant = "outline",
  confirm = false,
}: {
  inviteId: string;
  names: string[];
  grow: boolean;
  /** They were in potential places without a name: confirming makes those places sure. */
  confirm?: boolean;
  label: string;
  hint?: string;
  variant?: "default" | "outline" | "ghost";
}) {
  const [state, action, pending] = useActionState(async (prev: InviteFormState, form: FormData) => {
    const r = await addToInvite(prev, form);
    if (r.status === "saved") toast(confirm ? "Potvrdené" : names.length > 1 ? `Pridaní na pozvánku (${names.length})` : `${names[0]} je na pozvánke`);
    return r;
  }, initialInviteState);
  return (
    <form action={action} className="inline-flex flex-col items-start gap-1" onClick={(e) => e.stopPropagation()}>
      <input type="hidden" name="invite" value={inviteId} />
      <input type="hidden" name="grow" value={grow ? "1" : ""} />
      {confirm && <input type="hidden" name="confirm" value="1" />}
      {names.map((n) => (
        <input key={n} type="hidden" name="name" value={n} />
      ))}
      <Button type="submit" size="sm" variant={variant} disabled={pending} aria-busy={pending || undefined}>
        <Icon name={confirm ? "check" : "userAdd"} data-icon="inline-start" />
        {pending ? "Ukladám…" : label}
        {hint && <span className="sr-only"> {hint}</span>}
      </Button>
      {state.status === "error" && <FieldError>{state.message}</FieldError>}
    </form>
  );
}

/** A short mark for where a person stands against their invitation. */
export function FitBadge({ person, invites }: { person: Pick<Person, "fit" | "alsoOn" | "pending" | "dropped">; invites: Map<string, Invite> }) {
  if (person.dropped === "excluded") return <Badge variant="outline">nerátame</Badge>;
  if (person.dropped === "elsewhere")
    return <Badge variant="outline">ráta sa na pozvánke {(person.alsoOn && invites.get(person.alsoOn)?.household) || "inde"}</Badge>;
  return (
    <>
      {person.pending && (
        <Badge variant="potential">
          <Icon name="userQuestion" data-icon="inline-start" />
          {person.pending === "invite" ? "zatiaľ nepozvaní" : "potenciálne miesto"}
        </Badge>
      )}
      {person.fit === "extra" && <Badge variant="review">navyše</Badge>}
      {person.fit === "slot" && <Badge variant="info">voľné miesto</Badge>}
      {person.alsoOn && <Badge variant="outline">aj {invites.get(person.alsoOn)?.household ?? "inde"}</Badge>}
    </>
  );
}

/** Cards shown before „Zobraziť ďalšie“, so the answers table stays in reach. */
const PREVIEW = 4;

type Card =
  | { kind: "link"; review: Extract<Review, { kind: "unlinked" | "ambiguous" | "spans" }>; answer: StoredAnswer }
  | { kind: "extra"; review: Extract<Review, { kind: "extra" }>; invite: Invite }
  | { kind: "potential"; review: Extract<Review, { kind: "potentialInvite" | "potentialPlace" }>; invite: Invite }
  | { kind: "other"; review: Review };

/**
 * „Na potvrdenie“: answers the names couldn't link for sure, people beyond what
 * an invitation is for, and the rest of the review list, each with what settles it.
 */
export function ReviewQueue({
  answers,
  invites,
  guests,
  onOpenAnswer,
  onNewInvite,
}: {
  answers: StoredAnswer[];
  invites: Invite[];
  guests: Guests;
  onOpenAnswer: (id: string) => void;
  /** Opens the invite form filled from this answer; saving assigns it. */
  onNewInvite: (answer: StoredAnswer) => void;
}) {
  const answerById = useMemo(() => new Map(answers.map((a) => [a.id, a])), [answers]);
  const inviteById = useMemo(() => new Map(invites.map((i) => [i.id, i])), [invites]);
  const cards = (() => {
    const out: Card[] = [];
    for (const r of guests.reviews) {
      if (r.kind === "unlinked" || r.kind === "ambiguous" || r.kind === "spans") {
        const answer = answerById.get(r.answerId);
        if (answer) out.push({ kind: "link", review: r, answer });
      } else if (r.kind === "extra") {
        const invite = inviteById.get(r.inviteId);
        if (invite) out.push({ kind: "extra", review: r, invite });
      } else if (r.kind === "potentialInvite" || r.kind === "potentialPlace") {
        const invite = inviteById.get(r.inviteId);
        if (invite) out.push({ kind: "potential", review: r, invite });
      } else out.push({ kind: "other", review: r });
    }
    // Answers with a likely invitation first (one tap settles them), then people extra, then answers with no lead.
    const rank = (c: Card) => (c.kind === "link" ? ((guests.suggestions[c.answer.id]?.length ?? 0) > 0 ? 0 : 2) : c.kind === "extra" || c.kind === "potential" ? 1 : 3);
    return out.sort((a, b) => rank(a) - rank(b));
  })();
  const [all, setAll] = useState(false);
  const [sheet, setSheet] = useState(false);

  // Everything settled: close the sheet now, or it would reopen by itself with the next item.
  if (cards.length === 0 && sheet) setSheet(false);
  if (cards.length === 0) return null;
  const main = cards.filter((c) => c.kind !== "other");
  const others = cards.filter((c) => c.kind === "other");
  const description =
    "Mená, ktoré sa nedali priradiť s istotou, ľudia, s ktorými pozvánka nepočíta, zatiaľ nepozvaní či potenciálni hostia, ktorí odpovedali, a čo len vy viete posúdiť. Po vyriešení odtiaľto zmiznú.";

  // `inSheet`: the phone's sheet, all cards at once (it scrolls by itself), and opening an
  // answer or a new invitation closes it first, since those open a sheet of their own.
  const body = (inSheet: boolean) => {
    const shown = all || inSheet ? main : main.slice(0, PREVIEW);
    const open = (id: string) => (setSheet(false), onOpenAnswer(id));
    const fresh = (a: StoredAnswer) => (setSheet(false), onNewInvite(a));
    return (
      <div className={cn("grid gap-3", !inSheet && "px-(--card-spacing) pb-(--card-spacing) lg:grid-cols-2")}>
        {shown.map((c) =>
          c.kind === "link" ? (
            <LinkCard key={c.review.answerId} card={c} invites={invites} inviteById={inviteById} guests={guests} onOpen={open} onNewInvite={fresh} />
          ) : c.kind === "extra" ? (
            <ExtraCard key={c.invite.id} card={c} answerById={answerById} inviteById={inviteById} onOpen={open} />
          ) : c.kind === "potential" ? (
            <PotentialCard key={`${c.review.kind}-${c.invite.id}`} card={c} answerById={answerById} onOpen={open} />
          ) : null,
        )}
        {main.length > shown.length && (
          <Button type="button" variant="outline" className="w-fit lg:col-span-2" onClick={() => setAll(true)}>
            Zobraziť ďalšie ({main.length - shown.length})
          </Button>
        )}
        {others.length > 0 && (
          <ul className="flex flex-col divide-y rounded-lg bg-background lg:col-span-2" aria-label="Ďalšie na kontrolu">
            {others.map((c) => {
              const t = describeReview(c.review, answerById, inviteById);
              return (
                <li key={t.key} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 px-4 py-3">
                  <span className="min-w-0 flex-1 basis-64 text-xs/relaxed">
                    <span className="flex flex-wrap items-center gap-2 font-semibold">
                      <Badge variant="review">{FLAG[c.review.kind]}</Badge>
                      {t.title}
                    </span>
                    <span className="mt-1 block text-muted-foreground">{t.detail}</span>
                  </span>
                  <div className="flex flex-wrap items-start gap-1 max-md:gap-2 touch:gap-2">
                    {canSettle(c.review, answerById) && <SettleReview reviewKey={reviewKey(c.review)} hint={t.title} />}
                    <Button variant="ghost" size="sm" asChild>
                      <a href={t.href}>
                        Otvoriť
                        <Icon name="chevron" data-icon="inline-end" />
                      </a>
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    );
  };

  return (
    <>
      <Panel
        id="na-potvrdenie"
        anchor="potvrdit"
        icon="userQuestion"
        className="phone:hidden"
        title={
          <>
            Na potvrdenie <Badge variant="review" className="tabular-nums">{things(cards.length)}</Badge>
          </>
        }
        description={description}
      >
        {body(false)}
      </Panel>
      {/* Phones: the queue would push the answers ~1000px down, so it waits behind one row and opens as a sheet. */}
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => setSheet(true)}
        className="adm-press-row hidden min-h-13 w-full items-center gap-3 rounded-lg bg-card px-3.5 text-left ring-1 ring-foreground/8 active:bg-muted/50 phone:flex"
      >
        <IconTile name="userQuestion" />
        <span className="min-w-0 flex-1 text-sm font-semibold">Na potvrdenie</span>
        <Badge variant="review" className="tabular-nums">
          {things(cards.length)}
        </Badge>
        <Icon name="chevron" className="size-4 text-muted-foreground" />
      </button>
      <Drawer open={sheet} onClose={() => setSheet(false)} title="Na potvrdenie" sub={description}>
        {body(true)}
      </Drawer>
    </>
  );
}

function QueueCard({ children, className }: { children: React.ReactNode; className?: string }) {
  return <article className={cn("flex min-w-0 flex-col gap-3 rounded-lg bg-background p-4", className)}>{children}</article>;
}

function LinkCard({
  card: { review, answer: a },
  invites,
  inviteById,
  guests,
  onOpen,
  onNewInvite,
}: {
  card: Extract<Card, { kind: "link" }>;
  invites: Invite[];
  inviteById: Map<string, Invite>;
  guests: Guests;
  onOpen: (id: string) => void;
  onNewInvite: (answer: StoredAnswer) => void;
}) {
  const names = a.attending && a.party.length ? a.party : [a.name];
  const list = (guests.suggestions[a.id] ?? []).filter((s) => inviteById.has(s.inviteId));
  return (
    <QueueCard>
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold [overflow-wrap:anywhere]">
            <button type="button" className="text-left hover:underline touch:flex touch:min-h-11 touch:items-center" onClick={() => onOpen(a.id)}>
              {a.name}
            </button>
          </h3>
          <p className="text-xs text-muted-foreground">
            {a.attending ? `Príde, ${people(a.guests)}` : "Nepríde"} · {ago(a.submittedAt)}
          </p>
        </div>
        <Badge variant="review">{review.kind === "ambiguous" ? "Viac možností" : review.kind === "spans" ? FLAG.spans : "Bez pozvánky"}</Badge>
      </header>
      {names.length > 1 && (
        <ul className="flex flex-wrap gap-1.5" aria-label="Ľudia v odpovedi">
          {names.map((n, i) => (
            <li key={i} className="rounded-full bg-card px-2.5 py-1 text-xs ring-1 ring-border">
              {n}
            </li>
          ))}
        </ul>
      )}
      {review.kind === "spans" && <p className="text-xs/relaxed text-muted-foreground">V odpovedi sú ľudia z viacerých pozvánok. Priraďte ju k pozvánke toho, kto odpovedal.</p>}
      {list.length > 0 ? (
        <ul className="flex flex-col gap-1.5" aria-label="Možné pozvánky">
          {list.map((s, i) => {
            const inv = inviteById.get(s.inviteId)!;
            const st = guests.invites[s.inviteId];
            return (
              <li key={s.inviteId} className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-card px-3 py-2 ring-1 ring-border">
                <span className="min-w-0 text-xs/relaxed">
                  <strong className="block font-semibold">{inv.household}</strong>
                  <span className="block text-muted-foreground">
                    {s.typed} ≈ {s.listed} · {MATCH_LABEL[s.kind]}
                  </span>
                  <span className="block text-muted-foreground">
                    {st?.status === "waiting" ? `čaká na odpoveď · ${people(inv.expected)}` : `už má odpoveď · ${ofPlaces(st?.coming ?? 0, inv.expected)}`}
                  </span>
                </span>
                <AssignButton answerId={a.id} inviteId={inv.id} primary={i === 0} household={inv.household} />
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-xs/relaxed text-muted-foreground">Žiadna pozvánka sa na tieto mená nepodobá.</p>
      )}
      <footer className="mt-auto flex flex-wrap items-start gap-2">
        <InvitePicker answerId={a.id} invites={invites} guests={guests} label={list.length ? "Iná pozvánka" : "Vybrať pozvánku"} />
        <Button type="button" variant="ghost" onClick={() => onNewInvite(a)}>
          <Icon name="mailAdd" data-icon="inline-start" />
          Nová pozvánka
        </Button>
        {/* A no from someone not on the list needs no invitation made just to clear it. */}
        {review.kind === "unlinked" && !a.attending && (
          <SettleReview reviewKey={reviewKey(review)} label="Nie je na zozname, len na vedomie" hint={a.name} />
        )}
      </footer>
    </QueueCard>
  );
}

function AssignButton({ answerId, inviteId, primary, household }: { answerId: string; inviteId: string; primary: boolean; household: string }) {
  const [state, action, pending] = useActionState(async (prev: AdminFormState, form: FormData) => {
    const r = await assignInvite(prev, form);
    // The card leaves the list once saved, so say where the answer went.
    if (r.status === "saved") toast(`Priradené k pozvánke ${household}`);
    return r;
  }, initialAdminState);
  return (
    <form action={action} className="inline-flex flex-col items-end gap-1">
      <input type="hidden" name="id" value={answerId} />
      <input type="hidden" name="invite" value={inviteId} />
      <Button type="submit" size="sm" variant={primary ? "default" : "outline"} disabled={pending} aria-busy={pending || undefined}>
        <Icon name="check" data-icon="inline-start" />
        {pending ? "Ukladám…" : "Priradiť"}
        <span className="sr-only"> k pozvánke {household}</span>
      </Button>
      {state.status === "error" && <FieldError>{state.message}</FieldError>}
    </form>
  );
}

function ExtraCard({
  card: { review, invite },
  answerById,
  inviteById,
  onOpen,
}: {
  card: Extract<Card, { kind: "extra" }>;
  answerById: Map<string, StoredAnswer>;
  inviteById: Map<string, Invite>;
  onOpen: (id: string) => void;
}) {
  const fresh = review.people.filter((p) => !p.alsoOn).map((p) => p.name);
  return (
    <QueueCard>
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold [overflow-wrap:anywhere]">
            <a href={`/admin/pozvani?id=${invite.id}`} className="hover:underline touch:flex touch:min-h-11 touch:items-center">
              {invite.household}
            </a>
          </h3>
          <p className="text-xs text-muted-foreground">
            Prídu {ofPlaces(review.coming, invite.expected)}
            {invite.members.length > 0 && ` · na pozvánke: ${invite.members.join(", ")}`}
          </p>
        </div>
        <Badge variant="review">Navyše {review.people.length}</Badge>
      </header>
      <ul className="flex flex-col gap-1.5" aria-label="Ľudia navyše">
        {review.people.map((p, i) => {
          const from = answerById.get(p.answerId);
          return (
            <li key={`${p.answerId}-${i}`} className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-card px-3 py-2 ring-1 ring-border">
              <span className="min-w-0 text-xs/relaxed">
                <strong className="block font-semibold">{p.name}</strong>
                <span className="block text-muted-foreground">
                  z odpovede{" "}
                  <button type="button" className="underline underline-offset-2 touch:inline-flex touch:min-h-11 touch:items-center" onClick={() => onOpen(p.answerId)}>
                    {from?.name ?? "?"}
                  </button>
                  {p.alsoOn && ` · je aj na pozvánke ${inviteById.get(p.alsoOn)?.household ?? "?"}`}
                </span>
              </span>
              <div className="flex flex-wrap items-start gap-1 max-md:gap-2 touch:gap-2">
                {/* Named on another invitation: adding them here would put them on two. */}
                {!p.alsoOn && (
                  <AddToInvite inviteId={invite.id} names={[p.name]} grow label="Pridať na pozvánku" hint={`${p.name} na pozvánku ${invite.household}`} />
                )}
                <CountPerson answerId={p.answerId} name={p.name} counted />
              </div>
            </li>
          );
        })}
      </ul>
      {fresh.length > 1 && (
        <footer className="mt-auto">
          <AddToInvite inviteId={invite.id} names={fresh} grow label={`Pridať všetkých (${fresh.length})`} variant="default" />
        </footer>
      )}
    </QueueCard>
  );
}

/**
 * Potential people who replied: on a potential invitation (moving it to the active
 * ones confirms them all), or in potential places without a name (each confirmed by name).
 */
function PotentialCard({
  card: { review, invite },
  answerById,
  onOpen,
}: {
  card: Extract<Card, { kind: "potential" }>;
  answerById: Map<string, StoredAnswer>;
  onOpen: (id: string) => void;
}) {
  const whole = review.kind === "potentialInvite";
  const answerIds = whole ? review.answerIds : [...new Set(review.people.map((p) => p.answerId))];
  return (
    <QueueCard className="outline-1 outline-potential/50 outline-dashed">
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold [overflow-wrap:anywhere]">
            <a href={`/admin/pozvani?id=${invite.id}`} className="hover:underline touch:flex touch:min-h-11 touch:items-center">
              {invite.household}
            </a>
          </h3>
          <p className="text-xs text-muted-foreground">
            {whole
              ? "Zatiaľ nepozvaní hostia odpovedali „áno“. Kým pozvánku nepresuniete medzi aktívne, nikto z nej sa nezaráta."
              : "Na potenciálnom mieste bez mena. Zaráta sa, keď potvrdíte, že s ním počítate; ak nie, nerátajte ho."}
          </p>
        </div>
        <Badge variant="potential">
          <Icon name="userQuestion" data-icon="inline-start" />
          {whole ? "Zatiaľ nepozvaní" : `Potvrdiť ${review.people.length}`}
        </Badge>
      </header>
      <p className="text-xs text-muted-foreground">
        {answerIds.length === 1 ? "Odpoveď " : "Odpovede "}
        {answerIds.map((id, i) => {
          const a = answerById.get(id);
          return (
            <span key={id}>
              {i > 0 && ", "}
              <button type="button" className="underline underline-offset-2 touch:inline-flex touch:min-h-11 touch:items-center" onClick={() => onOpen(id)}>
                {a?.name ?? "?"}
              </button>
              {a && !a.attending && " (nepríde)"}
            </span>
          );
        })}
      </p>
      {whole ? (
        <>
          {review.people.length > 0 && (
            <ul className="flex flex-wrap gap-1.5" aria-label="Ľudia, ktorí čakajú">
              {review.people.map((n, i) => (
                <li key={i} className="rounded-full bg-card px-2.5 py-1 text-xs ring-1 ring-border">
                  {n}
                </li>
              ))}
            </ul>
          )}
          <footer className="mt-auto">
            <MoveInvite invite={invite} variant="default" />
          </footer>
        </>
      ) : (
        <ul className="flex flex-col gap-1.5" aria-label="Ľudia na potenciálnych miestach">
          {review.people.map((p, i) => (
            <li key={`${p.answerId}-${i}`} className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-card px-3 py-2 ring-1 ring-border">
              <strong className="min-w-0 text-xs font-semibold">{p.name}</strong>
              <div className="flex flex-wrap items-start gap-1 max-md:gap-2 touch:gap-2">
                <AddToInvite
                  inviteId={invite.id}
                  names={[p.name]}
                  grow={false}
                  confirm
                  label="Potvrdiť"
                  hint={`${p.name} na pozvánke ${invite.household}`}
                  variant="default"
                />
                <CountPerson answerId={p.answerId} name={p.name} counted />
              </div>
            </li>
          ))}
        </ul>
      )}
    </QueueCard>
  );
}
