"use client";

import { Fragment, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useSearchParams } from "next/navigation";
import { saveLodging } from "@/app/admin/actions";
import { initialAdminState } from "@/lib/admin";
import { LODGING_FILTERS, LODGING_LIMITS, matchesLodging, PAYER_LABEL, PLACE_LABEL, PLACES, type Lodger, type LodgingFilter, type Payer, type Place } from "@/lib/lodging";
import { fold } from "@/lib/records";
import { cn } from "cn";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState, FilterChips, SearchBox, TableCard, Toolbar, ToolbarEnd } from "./DataTable";
import { plural } from "./format";
import { guard } from "./guard";
import { Icon } from "./Icon";
import { InlineConfirm } from "./InlineConfirm";
import { Named } from "./Initials";
import { PLACE_FILL } from "./LodgingOverview";
import { Notice } from "./PageHead";
import { Segmented } from "./Segmented";
import { toast } from "./Toast";

type GroupBy = "household" | "place" | "none";

const FILTER_LABEL: Record<LodgingFilter, string> = {
  all: "Všetci",
  hlinne: PLACE_LABEL.hlinne,
  zlatnik: PLACE_LABEL.zlatnik,
  other: PLACE_LABEL.other,
  noplace: "Bez miesta",
  us: PAYER_LABEL.us,
  guest: PAYER_LABEL.guest,
  nopayer: "Nevieme, kto platí",
};

const PAYER_OPTIONS = [
  { value: "us", label: "My" },
  { value: "guest", label: "Sami" },
  { value: "", label: "Nevieme" },
] as const;

/** What a household's members share, or `undefined` when they differ. */
const shared = <T,>(items: Lodger[], pick: (l: Lodger) => T): T | undefined => {
  const first = pick(items[0]);
  return items.every((l) => pick(l) === first) ? first : undefined;
};

/** Saves at once, without a form: every control on the list goes through here. */
function useSave() {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  // Bumped after a failed save, so the controls drop the choice that didn't stick.
  const [reset, setReset] = useState(0);
  // Whose rows are saving now and whose were just saved: a small mark beside their names.
  const [busy, setBusy] = useState<readonly string[]>([]);
  const [done, setDone] = useState<{ keys: readonly string[]; at: number } | null>(null);
  useEffect(() => {
    if (!done) return;
    const t = setTimeout(() => setDone(null), 1600);
    return () => clearTimeout(t);
  }, [done]);
  const save = (op: "set" | "add" | "remove", targets: string[], fields: Partial<Record<"place" | "placeNote" | "payer", string>> = {}) => {
    setBusy((b) => [...b, ...targets]);
    start(async () => {
      const form = new FormData();
      form.set("op", op);
      for (const t of targets) form.append("t", t);
      for (const [k, v] of Object.entries(fields)) form.set(k, v ?? "");
      const result = await guard(() => saveLodging(initialAdminState, form));
      setBusy((b) => b.filter((k) => !targets.includes(k)));
      if (result.status === "error" || result.status === "invalid") {
        setError(result.message ?? "Uloženie zlyhalo. Skúste to znova.");
        setReset((n) => n + 1);
        // The row may be far below the message at the top of the list.
        toast("Zmena sa neuložila");
      } else {
        setError(null);
        setDone({ keys: targets, at: Date.now() });
      }
    });
  };
  const mark = (key: string): Mark => (busy.includes(key) ? "saving" : done?.keys.includes(key) ? done.at : null);
  return { pending, error, reset, save, mark, dismiss: () => setError(null) };
}
/** A row's save state: saving, saved (when, so a second save replays the tick), or nothing. */
type Mark = "saving" | number | null;
type Save = ReturnType<typeof useSave>["save"];

export function PlaceSelect({
  value,
  mixed,
  label,
  onPick,
  className,
  dotClassName,
}: {
  value: Place | "";
  mixed?: boolean;
  label: string;
  onPick: (p: Place | "") => void;
  className?: string;
  dotClassName?: string;
}) {
  // The dot follows the choice at once, like PayerPick; the parent remounts it (key) with the saved value.
  const [current, setCurrent] = useState<Place | "" | undefined>(mixed ? undefined : value);
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-2", className)}>
      <span
        aria-hidden="true"
        className={cn("size-2.5 shrink-0 rounded-full transition-colors", current === undefined ? "bg-muted-foreground/30" : PLACE_FILL[current], dotClassName)}
      />
      <NativeSelect
        aria-label={label}
        defaultValue={mixed ? "mixed" : value}
        onChange={(e) => {
          if (e.target.value === "mixed") return;
          setCurrent(e.target.value as Place | "");
          onPick(e.target.value as Place | "");
        }}
        className="w-40 max-md:flex-1 [&_select]:bg-card max-md:[&_select]:h-11 max-md:[&_select]:text-[0.8125rem]"
      >
        {mixed && (
          <NativeSelectOption value="mixed" disabled>
            Rôzne
          </NativeSelectOption>
        )}
        {PLACES.map((p) => (
          <NativeSelectOption key={p} value={p}>
            {PLACE_LABEL[p]}
          </NativeSelectOption>
        ))}
        <NativeSelectOption value="">{PLACE_LABEL[""]}</NativeSelectOption>
      </NativeSelect>
    </span>
  );
}

export function PayerPick({
  name,
  value,
  label,
  onPick,
  className,
}: {
  name: string;
  value: Payer | "" | undefined;
  label: string;
  onPick: (p: Payer | "") => void;
  className?: string;
}) {
  // Shows the choice at once; the parent remounts it (key) with the saved value.
  const [current, setCurrent] = useState(value);
  return (
    <Segmented
      name={name}
      label={label}
      options={PAYER_OPTIONS}
      value={current ?? ("mixed" as Payer)}
      onChange={(p) => {
        setCurrent(p);
        onPick(p);
      }}
      className={cn("flex-nowrap max-md:w-full max-md:*:h-10 max-md:*:flex-1 max-md:*:justify-center", className)}
    />
  );
}

/** Where „Iné“ is: saved when the field is left or Enter is pressed. */
function PlaceNote({ value, name, onSave }: { value: string; name: string; onSave: (v: string) => void }) {
  return (
    <Input
      aria-label={`Kde presne: ${name}`}
      defaultValue={value}
      maxLength={LODGING_LIMITS.note}
      placeholder="Kde? Napríklad u rodiny"
      onBlur={(e) => e.target.value.trim() !== value && onSave(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          e.currentTarget.blur();
        }
      }}
      className="h-7 w-full bg-card text-xs max-md:h-11 max-md:text-[0.8125rem]"
    />
  );
}

/** Saving, then a tick that fades out: the only sign on the row itself that a change stuck. */
function SaveMark({ mark }: { mark: Mark }) {
  if (mark === "saving") return <Icon name="loader" size={14} className="adm-spin text-muted-foreground" />;
  if (mark === null) return null;
  return <Icon key={mark} name="check" size={14} className="animate-out fade-out fill-mode-forwards text-coming delay-1000 duration-500" />;
}

function PersonRow({
  l,
  n,
  cols,
  showHousehold,
  save,
  reset,
  pending,
  mark,
  arriving,
}: {
  l: Lodger;
  n: number;
  cols: number;
  showHousehold: boolean;
  save: Save;
  reset: number;
  pending: boolean;
  mark: Mark;
  /** Shown because its group was just opened: the rows fade in under the heading. */
  arriving: boolean;
}) {
  const k = `${l.key}-${reset}`;
  const [confirming, setConfirming] = useState(false);
  const confirmRef = useRef<HTMLTableCellElement>(null);
  const removeRef = useRef<HTMLButtonElement>(null);
  const asked = useRef(false);
  useEffect(() => {
    // Focus the quiet „Nie“, so the button that opened this isn't lost and Enter doesn't remove anyone;
    // after „Nie“, focus goes back to the × that asked.
    if (confirming) {
      asked.current = true;
      confirmRef.current?.querySelector<HTMLButtonElement>("button[type=button]")?.focus();
    } else if (asked.current) {
      asked.current = false;
      removeRef.current?.focus();
    }
  }, [confirming]);

  if (confirming) {
    return (
      <TableRow className="adm-fade">
        <TableCell ref={confirmRef} colSpan={cols} data-actions="" className="whitespace-normal">
          <InlineConfirm
            action={() => save("remove", [l.key])}
            label={`Odobrať z ubytovania: ${l.name}`}
            question={`Odobrať ${l.name} z ubytovania?`}
            confirm="Áno, odobrať"
            busy="Odoberám…"
            pending={pending}
            onCancel={() => setConfirming(false)}
          />
        </TableCell>
      </TableRow>
    );
  }

  return (
    <TableRow
      // Phones: the name with its remove button, then place and payer side by side (~125px a person).
      className={cn(
        "phone:grid-cols-[minmax(0,1fr)_auto]! phone:gap-x-2! phone:px-3! phone:py-3!",
        arriving && "motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-top-1 motion-safe:duration-200",
      )}
    >
      <TableCell className="text-right text-muted-foreground tabular-nums">{n}</TableCell>
      <TableHead scope="row" className="h-auto py-2.5 font-semibold whitespace-normal phone:col-[1]!">
        <Named name={l.name} tone={l.place ? "coming" : "waiting"}>
          <span className="inline-flex flex-wrap items-center gap-1.5">
            {l.name}
            {l.kid && <Badge variant="info">dieťa</Badge>}
            {l.source === "added" && <Badge variant="both">pridaný</Badge>}
            {l.source === "manual" && <Badge variant="both">mimo hostí</Badge>}
            <SaveMark mark={mark} />
          </span>
        </Named>
      </TableHead>
      <TableCell data-label="Miesto" className="whitespace-normal">
        <span className="flex flex-col gap-1.5 md:flex-row md:items-center">
          <PlaceSelect
            key={`p-${k}-${l.place}`}
            value={l.place}
            label={`Miesto: ${l.name}`}
            onPick={(place) => save("set", [l.key], { place })}
            // The card has no room for it beside the payer; the select names the place anyway.
            dotClassName="phone:hidden"
          />
          {l.place === "other" && (
            <span className="min-w-0 md:w-44">
              <PlaceNote key={`n-${k}-${l.placeNote}`} value={l.placeNote} name={l.name} onSave={(placeNote) => save("set", [l.key], { placeNote })} />
            </span>
          )}
        </span>
      </TableCell>
      <TableCell data-label="Kto platí">
        <PayerPick
          key={`$-${k}-${l.payer}`}
          name={`payer-${l.key}`}
          value={l.payer}
          label={`Kto platí: ${l.name}`}
          onPick={(payer) => save("set", [l.key], { payer })}
          className="phone:w-auto! phone:*:flex-none! phone:*:px-2!"
        />
      </TableCell>
      {showHousehold && (
        <TableCell data-label="Domácnosť" className="whitespace-normal phone:col-[1/-1]!">
          {l.household}
        </TableCell>
      )}
      {/* On a phone card it sits at the end of the name line. */}
      <TableCell data-actions="" className="w-10 text-right phone:col-[2]! phone:row-[1]! phone:self-center phone:justify-self-end">
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          ref={removeRef}
          onClick={() => setConfirming(true)}
          aria-label={`Odobrať z ubytovania: ${l.name}`}
          title="Odobrať z ubytovania"
          className="adm-noprint adm-press text-muted-foreground hover:text-destructive phone:-my-1.5"
        >
          <Icon name="close" />
        </Button>
      </TableCell>
    </TableRow>
  );
}

/**
 * Everyone who sleeps over, one row per person: the place and who pays, saved as soon as
 * they change. Grouped by household or place, collapsed until opened; a household's heading
 * sets the same for all of them.
 */
export function LodgingList({ staying }: { staying: Lodger[] }) {
  const params = useSearchParams();
  const asked = params.get("vyber");
  const filter: LodgingFilter = LODGING_FILTERS.find((f) => f === asked) ?? "all";
  const setFilter = (f: LodgingFilter) => {
    const url = new URL(window.location.href);
    if (f === "all") url.searchParams.delete("vyber");
    else url.searchParams.set("vyber", f);
    window.history.replaceState(null, "", url);
  };
  const [query, setQuery] = useState("");
  const [groupBy, setGroupBy] = useState<GroupBy>("household");
  // Groups start collapsed; these are the ones opened, per grouping („household:g:…“, „place:hlinne“).
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const { pending, error, reset, save, mark, dismiss } = useSave();
  // The household whose „Odobrať všetkých“ waits for a yes.
  const [confirmGroup, setConfirmGroup] = useState<string | null>(null);

  const counts = useMemo(() => {
    const c = Object.fromEntries(LODGING_FILTERS.map((f) => [f, 0])) as Record<LodgingFilter, number>;
    for (const l of staying) for (const f of LODGING_FILTERS) if (matchesLodging(f, l)) c[f]++;
    return c;
  }, [staying]);

  const q = fold(query);
  const shown = staying.filter((l) => matchesLodging(filter, l) && (!q || fold(`${l.name} ${l.household} ${l.placeNote}`).includes(q)));

  const groups = (() => {
    if (groupBy === "none") return [{ key: "all", name: "", items: shown }];
    const m = new Map<string, { key: string; name: string; items: Lodger[] }>();
    for (const l of shown) {
      const key = groupBy === "household" ? l.groupKey : l.place || "none";
      const name = groupBy === "household" ? l.household : PLACE_LABEL[l.place];
      const g = m.get(key) ?? { key, name, items: [] };
      g.items.push(l);
      m.set(key, g);
    }
    const order = (k: string) => (groupBy === "place" ? [...PLACES, "none"].indexOf(k) : 0);
    return [...m.values()].sort((a, b) => order(a.key) - order(b.key) || a.name.localeCompare(b.name, "sk"));
  })();

  const openKey = (k: string) => `${groupBy}:${k}`;
  // A search or a filter opens every group it finds someone in, so a match is never hidden
  // (the overview's „Bez miesta“ link lands on the people, not on closed headings).
  const narrowed = q !== "" || filter !== "all";
  const isOpen = (k: string) => groupBy === "none" || narrowed || expanded.has(openKey(k));
  const allOpen = groups.every((g) => isOpen(g.key));
  const toggle = (k: string) =>
    setExpanded((s) => {
      const next = new Set(s);
      if (next.has(openKey(k))) next.delete(openKey(k));
      else next.add(openKey(k));
      return next;
    });
  const setAll = (open: boolean) =>
    setExpanded((s) => {
      const next = new Set([...s].filter((k) => !k.startsWith(`${groupBy}:`)));
      if (open) for (const g of groups) next.add(openKey(g.key));
      return next;
    });

  const chips = LODGING_FILTERS.filter((f) => f === "all" || counts[f] > 0 || f === filter).map((f) => ({
    id: f,
    label: FILTER_LABEL[f],
    count: counts[f],
    alert: (f === "noplace" || f === "nopayer") && counts[f] > 0,
  }));
  const showHousehold = groupBy !== "household";
  const cols = 5 + Number(showHousehold);
  let n = 0;

  return (
    <div className="flex flex-col gap-3" aria-busy={pending}>
      {/* Stays under the top bar while the list scrolls; the negative margin keeps the spacing it had. A failed save shows here, in view. */}
      <div className="adm-noprint z-20 -my-2 flex flex-col gap-2 bg-card/95 px-(--card-spacing) py-2 phone:sticky phone:top-[calc(var(--adm-topbar-h)+var(--adm-safe-top))] phone:backdrop-blur-sm">
        <Toolbar>
          <SearchBox value={query} onChange={setQuery} placeholder="Meno, domácnosť, miesto…" />
          <ToolbarEnd>
            <div className="flex items-center gap-2 text-xs text-muted-foreground max-md:w-full">
              <span aria-hidden="true" className="max-sm:hidden">
                Zoskupiť
              </span>
              <Segmented
                name="lodgingGroupBy"
                label="Zoskupiť podľa"
                options={[
                  { value: "household", label: "Domácnosti" },
                  { value: "place", label: "Miesta" },
                  { value: "none", label: "Bez" },
                ]}
                value={groupBy}
                onChange={setGroupBy}
                className="flex-nowrap max-md:w-full max-md:*:flex-1 max-md:*:justify-center"
              />
            </div>
          </ToolbarEnd>
        </Toolbar>
        {/* One row on phones too: the chips swipe sideways beside the fold button. */}
        <div className="flex items-center justify-between gap-2 md:flex-wrap">
          <div className="min-w-0 max-md:flex-1">
            <FilterChips label="Filtrovať ubytovaných" value={filter} onChange={setFilter} options={chips} />
          </div>
          {groupBy !== "none" && groups.length > 0 && !narrowed && (
            <Button type="button" variant="ghost" size="sm" onClick={() => setAll(!allOpen)} className="adm-press shrink-0 text-muted-foreground max-md:min-h-11">
              <Icon name="unfold" data-icon="inline-start" />
              {allOpen ? "Zbaliť všetky" : "Rozbaliť všetky"}
            </Button>
          )}
        </div>
        {error && (
          <Notice>
            <span className="flex flex-wrap items-center justify-between gap-2">
              {error}
              <Button type="button" variant="ghost" size="sm" onClick={dismiss}>
                Zavrieť
              </Button>
            </span>
          </Notice>
        )}
        <p className="sr-only" role="status" aria-live="polite">
          {pending ? "Ukladám…" : ""}
        </p>
      </div>

      {shown.length === 0 ? (
        <EmptyState
          action={
            staying.length > 0 && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setFilter("all");
                  setQuery("");
                }}
              >
                Zobraziť všetkých
              </Button>
            )
          }
        >
          {staying.length === 0 ? "Na ubytovaní zatiaľ nikto nie je." : "Tomuto výberu nezodpovedá nikto."}
        </EmptyState>
      ) : (
        <TableCard flush>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead scope="col" className="w-10 text-right text-muted-foreground">
                #
              </TableHead>
              <TableHead scope="col">Meno</TableHead>
              <TableHead scope="col">Miesto</TableHead>
              <TableHead scope="col">Kto platí</TableHead>
              {showHousehold && <TableHead scope="col">Domácnosť</TableHead>}
              <TableHead scope="col" className="w-10">
                <span className="sr-only">Odobrať</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {groups.map((g) => {
              const keys = g.items.map((l) => l.key);
              const kids = g.items.filter((l) => l.kid).length;
              const place = shared(g.items, (l) => l.place);
              const payer = shared(g.items, (l) => l.payer);
              const many = g.items.length > 1;
              const open = isOpen(g.key);
              return (
                <Fragment key={g.key}>
                  {groupBy !== "none" && (
                    <TableRow data-group="" className="bg-muted/45 hover:bg-muted/45">
                      <TableCell colSpan={cols} className="py-1.5!">
                        <span className="flex flex-wrap items-center gap-x-3 gap-y-2">
                          <button
                            type="button"
                            aria-expanded={open}
                            onClick={() => toggle(g.key)}
                            disabled={narrowed}
                            className="adm-press -ml-1.5 flex min-h-9 min-w-0 flex-1 cursor-pointer flex-wrap items-center gap-x-3 gap-y-0.5 rounded-md px-1.5 text-left transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-default disabled:hover:bg-transparent max-md:min-h-11 touch:min-h-11"
                          >
                            <Icon
                              name="chevronDown"
                              size={16}
                              className={cn("shrink-0 text-muted-foreground transition-transform duration-200 motion-reduce:transition-none", !open && "-rotate-90")}
                            />
                            {groupBy === "place" && (
                              <span aria-hidden="true" className={cn("size-2.5 shrink-0 rounded-full", PLACE_FILL[(g.key === "none" ? "" : g.key) as Place | ""])} />
                            )}
                            <span className="text-[0.8125rem] font-semibold text-foreground">{g.name}</span>
                            <span className="text-xs text-muted-foreground tabular-nums">
                              {g.items.length} {plural(g.items.length, ["človek", "ľudia", "ľudí"])}
                              {kids > 0 && ` · ${kids} ${plural(kids, ["dieťa", "deti", "detí"])}`}
                              {/* Collapsed, the line still says where they sleep and who pays. */}
                              {groupBy === "household" &&
                                ` · ${place === undefined ? "rôzne miesta" : PLACE_LABEL[place]} · ${payer === undefined ? "rôzne platenie" : PAYER_LABEL[payer]}`}
                              {groupBy === "place" &&
                                ` · platíme my ${g.items.filter((l) => l.payer === "us").length} · sami ${g.items.filter((l) => l.payer === "guest").length} · nevieme ${g.items.filter((l) => l.payer === "").length}`}
                            </span>
                          </button>
                          {/* A household's controls: the same choice for everyone in it at once, open or not. */}
                          {groupBy === "household" && confirmGroup === g.key && (
                            <span className="adm-noprint adm-fade w-full md:w-auto">
                              <InlineConfirm
                                action={() => {
                                  save("remove", keys);
                                  setConfirmGroup(null);
                                }}
                                label={`Odobrať z ubytovania: ${g.name}`}
                                question={many ? `Odobrať všetkých ${g.items.length} z ubytovania?` : `Odobrať ${g.items[0].name} z ubytovania?`}
                                confirm="Áno, odobrať"
                                busy="Odoberám…"
                                pending={pending}
                                onCancel={() => setConfirmGroup(null)}
                              />
                            </span>
                          )}
                          {groupBy === "household" && (many || !open) && confirmGroup !== g.key && (
                            <span className={cn("adm-noprint flex w-full flex-wrap items-center gap-2 md:w-auto", !open && "max-md:hidden")}>
                              <span className={cn("text-xs text-muted-foreground max-md:w-full", !many && "invisible max-md:hidden")}>Všetkým:</span>
                              <PlaceSelect
                                key={`gp-${g.key}-${place ?? "mixed"}-${reset}`}
                                value={place ?? ""}
                                mixed={place === undefined}
                                label={`Miesto pre celú domácnosť ${g.name}`}
                                onPick={(p) => save("set", keys, { place: p })}
                                className="max-md:w-full"
                              />
                              <PayerPick
                                key={`g$-${g.key}-${payer ?? "mixed"}-${reset}`}
                                name={`payer-${g.key}`}
                                value={payer}
                                label={`Kto platí za celú domácnosť ${g.name}`}
                                onPick={(p) => save("set", keys, { payer: p })}
                              />
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => setConfirmGroup(g.key)}
                                className="adm-press justify-start text-muted-foreground hover:text-destructive max-md:min-h-11 md:min-w-34"
                              >
                                <Icon name="close" data-icon="inline-start" />
                                {many ? "Odobrať všetkých" : "Odobrať"}
                              </Button>
                            </span>
                          )}
                        </span>
                      </TableCell>
                    </TableRow>
                  )}
                  {g.items.map((l) => {
                    n++;
                    // A table's rows can't share one collapsing wrapper (adm-collapse), so an opened group's rows fade in instead.
                    if (!open) return null;
                    return (
                      <PersonRow
                        key={l.key}
                        l={l}
                        n={n}
                        cols={cols}
                        showHousehold={showHousehold}
                        save={save}
                        reset={reset}
                        pending={pending}
                        mark={mark(l.key)}
                        arriving={groupBy !== "none" && !narrowed}
                      />
                    );
                  })}
                </Fragment>
              );
            })}
          </TableBody>
        </TableCard>
      )}
    </div>
  );
}
