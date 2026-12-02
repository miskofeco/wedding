"use client";

import { useActionState, useId, useMemo, useState } from "react";
import { addLodgingGuest, saveLodging } from "@/app/admin/actions";
import { initialAdminState, type AdminFormState } from "@/lib/admin";
import { LODGING_LIMITS, PLACE_LABEL, PLACES, type Place } from "@/lib/lodging";
import { fold } from "@/lib/records";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { ActionBar, Drawer } from "./Drawer";
import { EmptyLine, Notice } from "./PageHead";
import { SearchBox } from "./DataTable";
import { guard } from "./guard";
import { Icon } from "./Icon";
import { Segmented } from "./Segmented";

export interface Candidate {
  key: string;
  name: string;
  kid: boolean;
  household: string;
  groupKey: string;
}

const PAYERS = [
  { value: "us", label: "My" },
  { value: "guest", label: "Sami" },
  { value: "", label: "Nevieme" },
] as const;

/** Place and payer for the people being added; both may stay undecided. */
function Choices({ prefix }: { prefix: string }) {
  const [place, setPlace] = useState<Place | "">("");
  return (
    <div className="grid gap-3 rounded-lg bg-muted/60 p-3 sm:grid-cols-2">
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${prefix}-place`} className="text-xs font-medium">
          Miesto
        </label>
        <NativeSelect
          id={`${prefix}-place`}
          name="place"
          value={place}
          onChange={(e) => setPlace(e.target.value as Place | "")}
          className="w-full [&_select]:bg-card max-md:[&_select]:h-11"
        >
          <NativeSelectOption value="">{PLACE_LABEL[""]}</NativeSelectOption>
          {PLACES.map((p) => (
            <NativeSelectOption key={p} value={p}>
              {PLACE_LABEL[p]}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        {place === "other" && (
          <Input name="placeNote" aria-label="Kde presne" placeholder="Kde? Napríklad u rodiny" maxLength={LODGING_LIMITS.note} className="bg-card max-md:h-11" />
        )}
      </div>
      <div className="flex flex-col gap-1.5">
        <span id={`${prefix}-payer`} className="text-xs font-medium">
          Kto platí
        </span>
        <Segmented name="payer" options={PAYERS} defaultValue="" label="Kto platí" className="flex-nowrap max-md:w-full max-md:*:h-10 max-md:*:flex-1 max-md:*:justify-center" />
      </div>
    </div>
  );
}

/** Undecided choices are left out, so adding someone back keeps what was set for them before. */
const withoutBlanks = (form: FormData) => {
  for (const k of ["place", "payer", "placeNote"]) if (form.get(k) === "") form.delete(k);
  return form;
};

function FromGuests({ candidates, onDone }: { candidates: Candidate[]; onDone: () => void }) {
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [state, action, pending] = useActionState(async (prev: AdminFormState, form: FormData) => {
    const result = await guard(() => saveLodging(prev, withoutBlanks(form)));
    if (result.status === "saved") {
      setPicked(new Set());
      onDone();
    }
    return result;
  }, initialAdminState);

  const q = fold(query);
  const groups = useMemo(() => {
    const m = new Map<string, { name: string; items: Candidate[] }>();
    for (const c of candidates) {
      const g = m.get(c.groupKey) ?? { name: c.household, items: [] };
      g.items.push(c);
      m.set(c.groupKey, g);
    }
    return [...m.entries()].map(([key, g]) => ({ key, ...g })).sort((a, b) => a.name.localeCompare(b.name, "sk"));
  }, [candidates]);
  const shown = groups.filter((g) => !q || fold(`${g.name} ${g.items.map((c) => c.name).join(" ")}`).includes(q));
  const toggle = (keys: string[], on: boolean) =>
    setPicked((s) => {
      const next = new Set(s);
      for (const k of keys) if (on) next.add(k);
      else next.delete(k);
      return next;
    });

  if (candidates.length === 0) return <EmptyLine>Všetci hostia, ktorí prídu, už sú na zozname.</EmptyLine>;

  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="op" value="add" />
      {[...picked].map((k) => (
        <input key={k} type="hidden" name="t" value={k} />
      ))}
      {/* The sheet is outside .adm, whose touch rules size an input group; this one is sized here. */}
      <div className="max-md:[&_[data-slot=input-group]]:min-h-11 touch:[&_[data-slot=input-group]]:min-h-11">
        <SearchBox value={query} onChange={setQuery} placeholder="Meno alebo domácnosť…" />
      </div>
      {/* On phones the list flows in the sheet, which scrolls; a box scrolling inside it traps the thumb. */}
      <div className="flex flex-col gap-1 rounded-lg bg-background/70 p-1.5 md:max-h-80 md:overflow-y-auto md:overscroll-contain">
        {shown.length === 0 && <EmptyLine className="p-2">Nikto takýto.</EmptyLine>}
        {shown.map((g) => {
          const keys = g.items.map((c) => c.key);
          const all = keys.every((k) => picked.has(k));
          const some = !all && keys.some((k) => picked.has(k));
          return (
            <fieldset key={g.key} className="rounded-md p-1">
              <legend className="sr-only">{g.name}</legend>
              {g.items.length > 1 && (
                <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-2 text-[0.8125rem] font-semibold hover:bg-muted/70 md:min-h-9">
                  <Checkbox className="size-4.5" checked={all ? true : some ? "indeterminate" : false} onCheckedChange={(v) => toggle(keys, v === true)} />
                  {g.name}
                  <span className="text-xs font-normal text-muted-foreground">celá domácnosť · {g.items.length}</span>
                </label>
              )}
              {g.items.map((c) => (
                <label
                  key={c.key}
                  className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-2 text-[0.8125rem] hover:bg-muted/70 data-[nested=true]:pl-8 md:min-h-9"
                  data-nested={g.items.length > 1}
                >
                  <Checkbox className="size-4.5" checked={picked.has(c.key)} onCheckedChange={(v) => toggle([c.key], v === true)} />
                  <span className={g.items.length > 1 ? undefined : "font-semibold"}>{c.name}</span>
                  {c.kid && <Badge variant="info">dieťa</Badge>}
                </label>
              ))}
            </fieldset>
          );
        })}
      </div>
      <Choices prefix="guests" />
      {state.status === "error" && <Notice>{state.message}</Notice>}
      {/* Pinned to the sheet's bottom while this list is in view; the section below has its own bar. */}
      <ActionBar className="mt-2 mb-0">
        <Button type="submit" disabled={pending || picked.size === 0} className="adm-press">
          {pending ? <Icon name="loader" className="adm-spin" data-icon="inline-start" /> : <Icon name="plus" data-icon="inline-start" />}
          {picked.size ? `Pridať (${picked.size})` : "Vyberte hostí"}
        </Button>
      </ActionBar>
    </form>
  );
}

function ByName({ onDone }: { onDone: () => void }) {
  const nameId = useId();
  const householdId = useId();
  const [state, action, pending] = useActionState(async (prev: AdminFormState, form: FormData) => {
    const result = await guard(() => addLodgingGuest(prev, form));
    if (result.status === "saved") onDone();
    return result;
  }, initialAdminState);

  return (
    <form action={action} className="flex flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <label htmlFor={nameId} className="text-xs font-medium">
            Meno
          </label>
          <Input
            id={nameId}
            name="name"
            required
            minLength={2}
            maxLength={LODGING_LIMITS.name}
            autoComplete="off"
            aria-invalid={!!state.errors.name || undefined}
            className="bg-card max-md:h-11"
          />
          {state.errors.name && <p className="text-xs text-destructive">{state.errors.name}</p>}
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={householdId} className="text-xs font-medium">
            Spolu s <span className="font-normal text-muted-foreground">(nepovinné)</span>
          </label>
          <Input id={householdId} name="household" maxLength={LODGING_LIMITS.household} placeholder="Napríklad Kapela" autoComplete="off" className="bg-card max-md:h-11" />
        </div>
      </div>
      <Choices prefix="name" />
      {state.status === "error" && <Notice>{state.message}</Notice>}
      <ActionBar>
        <Button type="submit" variant="outline" disabled={pending} className="adm-press">
          {pending ? <Icon name="loader" className="adm-spin" data-icon="inline-start" /> : <Icon name="plus" data-icon="inline-start" />}
          Pridať na ubytovanie
        </Button>
      </ActionBar>
    </form>
  );
}

/** „Pridať hostí“: people coming who aren't on the list yet, whole households at once, or anyone by name. */
export function LodgingAdd({ candidates }: { candidates: Candidate[] }) {
  const [open, setOpen] = useState(false);
  // A new form each opening, so nothing half-picked waits from last time.
  const [round, setRound] = useState(0);
  const close = () => setOpen(false);
  return (
    <>
      <Button
        className="adm-noprint adm-press max-md:min-h-11"
        onClick={() => {
          setRound((r) => r + 1);
          setOpen(true);
        }}
      >
        <Icon name="plus" data-icon="inline-start" />
        Pridať hostí
      </Button>
      <Drawer open={open} onClose={close} title="Pridať na ubytovanie" sub="Vyberte hostí zo zoznamu alebo napíšte meno niekoho, kto nie je medzi hosťami.">
        <div key={round} className="flex flex-col gap-8">
          <section aria-labelledby="add-guests-h" className="flex flex-col gap-3">
            <h3 id="add-guests-h" className="text-[0.8125rem] font-semibold">
              Z hostí, ktorí prídu
            </h3>
            <FromGuests candidates={candidates} onDone={close} />
          </section>
          <section aria-labelledby="add-name-h" className="flex flex-col gap-3">
            <h3 id="add-name-h" className="text-[0.8125rem] font-semibold">
              Niekto mimo zoznamu hostí
            </h3>
            <ByName onDone={close} />
          </section>
        </div>
      </Drawer>
    </>
  );
}
