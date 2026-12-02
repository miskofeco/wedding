"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { addInvitesInBulk, saveInvite } from "@/app/admin/actions";
import { initialInviteState, type InviteFormState } from "@/lib/admin";
import { guard } from "./guard";
import { INVITE_GROUPS, INVITE_LIMITS, SIDES, type Invite, type Side, type StoredAnswer } from "@/lib/records";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel, FieldLegend, FieldSeparator, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { Icon } from "./Icon";
import { Notice } from "./PageHead";
import { Segmented } from "./Segmented";

/** `keepNotes`: a save that comes back with a message (saved, but something to tell) stays open to show it. */
function useSave(action: (p: InviteFormState, f: FormData) => Promise<InviteFormState>, onDone: () => void, keepNotes = false) {
  return useActionState(async (prev: InviteFormState, form: FormData) => {
    const r = await guard(() => action(prev, form));
    if (r.status === "saved" && !(keepNotes && r.message)) onDone();
    return r;
  }, initialInviteState);
}

const sideOptions = (Object.keys(SIDES) as Side[]).map((s) => ({ value: s, label: SIDES[s] }));

function SidePick({ value, error }: { value: Side; error?: string }) {
  return (
    <FieldSet className="gap-0">
      <FieldLegend variant="label">Strana</FieldLegend>
      <Segmented name="side" options={sideOptions} defaultValue={value} />
      {error && <FieldError>{error}</FieldError>}
    </FieldSet>
  );
}

/** The fixed groups, then any other group already used, so editing an older invite keeps its value. */
function GroupSelect({ id, groups, value }: { id: string; groups: string[]; value?: string }) {
  const known: string[] = [...INVITE_GROUPS];
  const extra = [...new Set([...groups, value ?? ""])].filter((g) => g && !known.includes(g));
  return (
    <NativeSelect id={id} name="group" defaultValue={value ?? ""} className="w-full">
      <NativeSelectOption value="">Bez skupiny</NativeSelectOption>
      {[...known, ...extra].map((g) => (
        <NativeSelectOption key={g} value={g}>
          {g}
        </NativeSelectOption>
      ))}
    </NativeSelect>
  );
}

function Actions({ pending, label, busy, onCancel }: { pending: boolean; label: string; busy: string; onCancel: () => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      <Button type="submit" disabled={pending}>
        {pending ? busy : label}
      </Button>
      <Button type="button" variant="outline" onClick={onCancel} disabled={pending}>
        Zrušiť
      </Button>
    </div>
  );
}

let rowSeq = 0;
const row = (value = "") => ({ key: ++rowSeq, value });

/**
 * The names on an invitation, one field each. Enter in a name adds the next
 * row (or moves to it); removing a row moves focus to its neighbour.
 */
function MemberRows({ initial, error, onCount }: { initial: string[]; error?: string; onCount: (n: number) => void }) {
  const [rows, setRows] = useState(() => (initial.length ? initial : [""]).map(row));
  const list = useRef<HTMLOListElement>(null);
  // The row to focus once the list has rendered (a new row, or the neighbour of a removed one).
  const focusAt = useRef<number | null>(null);
  const focusRow = (i: number) => {
    focusAt.current = i;
  };
  useEffect(() => {
    if (focusAt.current === null) return;
    list.current?.querySelectorAll<HTMLInputElement>("input")[focusAt.current]?.focus();
    focusAt.current = null;
  }, [rows]);
  const update = (next: ReturnType<typeof row>[]) => {
    setRows(next);
    onCount(next.filter((r) => r.value.trim()).length);
  };
  const add = (at = rows.length) => {
    if (rows.length >= INVITE_LIMITS.members) return;
    update([...rows.slice(0, at), row(), ...rows.slice(at)]);
    focusRow(at);
  };
  const remove = (i: number) => {
    const next = rows.length > 1 ? rows.filter((_, j) => j !== i) : [row()];
    update(next);
    focusRow(Math.max(0, i - 1));
  };
  return (
    <FieldSet className="gap-2" data-invalid={error ? true : undefined}>
      <FieldLegend variant="label">Mená na pozvánke</FieldLegend>
      <FieldDescription className="-mt-1">Každý človek vo vlastnom riadku. Podľa mien sa odpovede priradia k pozvánke samy, aj keď hosť napíše „Barča“ namiesto „Barbora“.</FieldDescription>
      <ol ref={list} className="flex flex-col gap-1.5">
        {rows.map((r, i) => (
          <li key={r.key} className="flex items-center gap-1.5">
            <Input
              name="member"
              aria-label={`${i + 1}. meno`}
              placeholder={i === 0 ? "napríklad Ján Novák" : "Meno a priezvisko"}
              autoComplete="off"
              maxLength={INVITE_LIMITS.household}
              value={r.value}
              aria-invalid={error ? true : undefined}
              onChange={(e) => update(rows.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))}
              onKeyDown={(e) => {
                if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
                e.preventDefault();
                if (i < rows.length - 1) list.current?.querySelectorAll<HTMLInputElement>("input")[i + 1]?.focus();
                else if (r.value.trim()) add();
              }}
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="text-muted-foreground"
              aria-label={`Odstrániť ${r.value.trim() || `${i + 1}. meno`}`}
              disabled={rows.length === 1 && !r.value}
              onClick={() => remove(i)}
            >
              <Icon name="userRemove" />
            </Button>
          </li>
        ))}
      </ol>
      <Button type="button" variant="outline" className="w-fit" onClick={() => add()} disabled={rows.length >= INVITE_LIMITS.members}>
        <Icon name="userAdd" data-icon="inline-start" />
        Pridať meno
      </Button>
      {error && <FieldError>{error}</FieldError>}
    </FieldSet>
  );
}

/** Places on the invitation: follows the number of names until set by hand (`value` null). */
function PlacesField({ p, named, value, onChange, error, invalid }: {
  p: string;
  named: number;
  value: string | null;
  onChange: (v: string) => void;
  error: React.ReactNode;
  invalid: object;
}) {
  const shown = value ?? String(Math.max(1, named));
  const n = Number.parseInt(shown, 10) || 0;
  const set = (v: number) => onChange(String(Math.min(INVITE_LIMITS.expectedMax, Math.max(1, v))));
  const free = n - named;
  return (
    <Field data-invalid={error ? true : undefined}>
      <FieldLabel htmlFor={`${p}-expected`}>Počet miest</FieldLabel>
      <div className="flex w-fit items-center gap-1.5">
        <Button type="button" variant="secondary" size="icon" aria-label="O miesto menej" disabled={n <= 1} onClick={() => set(n - 1)}>
          <Icon name="minus" />
        </Button>
        <Input
          className="w-16 text-center tabular-nums"
          id={`${p}-expected`}
          name="expected"
          type="number"
          inputMode="numeric"
          min={1}
          max={INVITE_LIMITS.expectedMax}
          value={shown}
          onChange={(e) => onChange(e.target.value)}
          {...invalid}
        />
        <Button type="button" variant="secondary" size="icon" aria-label="O miesto viac" disabled={n >= INVITE_LIMITS.expectedMax} onClick={() => set(n + 1)}>
          <Icon name="plus" />
        </Button>
      </div>
      <FieldDescription aria-live="polite">
        {n < 1
          ? "Zadajte počet miest."
          : free > 0
          ? `${free} ${free === 1 ? "miesto" : free < 5 ? "miesta" : "miest"} bez mena, napríklad pre partnera alebo deti.`
          : free < 0
            ? "Menej miest ako mien."
            : "Presne pre ľudí na pozvánke."}
      </FieldDescription>
      {error}
    </Field>
  );
}

/**
 * Add or edit one invitation. `fromAnswer` starts a new one with that answer's
 * people, and saving assigns the answer to it.
 */
export function InviteEditor({ invite, fromAnswer, groups, onDone }: { invite?: Invite; fromAnswer?: StoredAnswer; groups: string[]; onDone: () => void }) {
  const [state, action, pending] = useSave(saveInvite, onDone, true);
  const p = invite ? `i-${invite.id}` : fromAnswer ? `i-from-${fromAnswer.id}` : "i-new";
  const startNames = invite?.members ?? (fromAnswer ? (fromAnswer.attending && fromAnswer.party.length ? fromAnswer.party : [fromAnswer.name]) : []);
  const [named, setNamed] = useState(startNames.length);
  const [places, setPlaces] = useState<string | null>(invite ? String(invite.expected) : null);
  const err = (f: keyof InviteFormState["errors"]) => (state.errors[f] ? <FieldError id={`${p}-${f}-error`}>{state.errors[f]}</FieldError> : null);
  const invalid = (f: keyof InviteFormState["errors"]) =>
    state.errors[f] ? { "aria-invalid": true as const, "aria-describedby": `${p}-${f}-error` } : {};

  // Saved, with something left to do (the answer couldn't be assigned): say so, and don't offer to save it twice.
  if (state.status === "saved" && state.message)
    return (
      <div className="flex flex-col gap-4">
        <Notice tone="review">{state.message}</Notice>
        <Button type="button" className="w-fit" onClick={onDone}>
          Zavrieť
        </Button>
      </div>
    );

  return (
    <form action={action} noValidate>
      <input type="hidden" name="id" value={invite?.id ?? ""} />
      <input type="hidden" name="updatedAt" value={invite?.updatedAt ?? ""} />
      {fromAnswer && <input type="hidden" name="assign" value={fromAnswer.id} />}
      <FieldGroup>
        {state.status === "error" && <Notice>{state.message}</Notice>}
        {fromAnswer && (
          <Notice tone="info">
            Vytvára sa z odpovede <strong>{fromAnswer.name}</strong>. Po uložení sa k nej odpoveď priradí.
          </Notice>
        )}
        <Field data-invalid={state.errors.household ? true : undefined}>
          <FieldLabel htmlFor={`${p}-household`}>Domácnosť</FieldLabel>
          <Input
            id={`${p}-household`}
            name="household"
            required
            maxLength={INVITE_LIMITS.household}
            placeholder="napríklad Novákovci"
            defaultValue={invite?.household ?? fromAnswer?.name}
            {...invalid("household")}
          />
          <FieldDescription>Ako ju poznáte vy. Hosťom sa nezobrazuje.</FieldDescription>
          {err("household")}
        </Field>
        <MemberRows initial={startNames} error={state.errors.members} onCount={setNamed} />
        <PlacesField p={p} named={named} value={places} onChange={setPlaces} error={err("expected")} invalid={invalid("expected")} />
        <FieldSeparator />
        <SidePick value={invite?.side ?? "both"} error={state.errors.side} />
        <Field>
          <FieldLabel htmlFor={`${p}-group`}>Skupina</FieldLabel>
          <GroupSelect id={`${p}-group`} groups={groups} value={invite?.group} />
        </Field>
        <Field>
          <FieldLabel htmlFor={`${p}-contact`}>Telefón alebo e-mail</FieldLabel>
          <Input id={`${p}-contact`} name="contact" maxLength={INVITE_LIMITS.contact} autoComplete="off" defaultValue={invite?.contact} />
          <FieldDescription>Na pripomienku cez SMS alebo e-mail.</FieldDescription>
        </Field>
        <Field>
          <FieldLabel htmlFor={`${p}-note`}>Poznámka</FieldLabel>
          <Textarea id={`${p}-note`} name="note" rows={2} maxLength={INVITE_LIMITS.note} defaultValue={invite?.note} />
        </Field>
        <Actions pending={pending} label={invite ? "Uložiť zmeny" : fromAnswer ? "Vytvoriť a priradiť" : "Pridať pozvánku"} busy="Ukladám…" onCancel={onDone} />
      </FieldGroup>
    </form>
  );
}

/** Paste a list: one household per line. */
export function BulkInvites({ groups, onDone }: { groups: string[]; onDone: () => void }) {
  const [state, action, pending] = useSave(addInvitesInBulk, onDone);
  return (
    <form action={action} noValidate>
      <FieldGroup>
        {state.status === "error" && <Notice>{state.message}</Notice>}
        <Field data-invalid={state.errors.household ? true : undefined}>
          <FieldLabel htmlFor="bulk-lines">Zoznam</FieldLabel>
          <Textarea
            className="min-h-48"
            id="bulk-lines"
            name="lines"
            rows={10}
            placeholder={"Novákovci; 4\nJán Kováč, Eva Kováčová\nTeta Mária"}
            aria-invalid={state.errors.household ? true : undefined}
            aria-describedby="bulk-help"
          />
          <FieldDescription id="bulk-help">
            Jedna domácnosť na riadok. Za bodkočiarkou počet ľudí („Novákovci; 4“), alebo mená oddelené čiarkou („Ján Kováč, Eva Kováčová“). Dá sa
            vložiť aj z Excelu.
          </FieldDescription>
          {state.errors.household && <FieldError>{state.errors.household}</FieldError>}
        </Field>
        <SidePick value="both" />
        <Field>
          <FieldLabel htmlFor="bulk-group">Skupina pre všetkých</FieldLabel>
          <GroupSelect id="bulk-group" groups={groups} />
        </Field>
        <Actions pending={pending} label="Pridať všetkých" busy="Pridávam…" onCancel={onDone} />
      </FieldGroup>
    </form>
  );
}
