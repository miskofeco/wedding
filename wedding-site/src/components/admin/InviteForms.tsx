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
import { ActionBar } from "./Drawer";
import { Icon } from "./Icon";
import { Notice } from "./PageHead";
import { Segmented } from "./Segmented";

/**
 * A form's unsaved edits, for its Drawer's `keep`. The returned `edit` marks the draft as
 * edited (call it from a form-level onChange and from buttons that change the draft without a
 * field: add a row, a stepper); `onDirty(false)` follows a save and the form closing, so the
 * Drawer never stays locked with nothing left to lose. Pass a stable `onDirty` (a state setter).
 */
export function useDraft(onDirty?: (dirty: boolean) => void) {
  const edited = useRef(false);
  useEffect(() => () => onDirty?.(false), [onDirty]);
  return {
    edit: () => {
      if (edited.current) return;
      edited.current = true;
      onDirty?.(true);
    },
    saved: () => {
      // A save that keeps the form open (a note to show) must guard the next edits again.
      edited.current = false;
      onDirty?.(false);
    },
  };
}

/** `keepNotes`: a save that comes back with a message (saved, but something to tell) stays open to show it. */
function useSave(action: (p: InviteFormState, f: FormData) => Promise<InviteFormState>, onDone: () => void, keepNotes = false, onSaved?: () => void) {
  return useActionState(async (prev: InviteFormState, form: FormData) => {
    const r = await guard(() => action(prev, form));
    if (r.status === "saved") onSaved?.();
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
    <ActionBar>
      <Button type="button" variant="outline" onClick={onCancel} disabled={pending}>
        Zrušiť
      </Button>
      <Button type="submit" disabled={pending}>
        {pending ? busy : label}
      </Button>
    </ActionBar>
  );
}

let rowSeq = 0;
const row = (value = "", maybe = false) => ({ key: ++rowSeq, value, maybe });

/** Whole invitation active, or its people not invited yet (`potential` in the data). */
const potentialOptions = [
  { value: "0", label: "Aktívna" },
  { value: "1", label: "Zatiaľ nepozvaní" },
] as const;

/**
 * The names on an invitation, one field each. Enter in a name adds the next
 * row (or moves to it); removing a row moves focus to its neighbour. „Možno“
 * marks a person as potential: posted as `potentialMember` with their name.
 */
function MemberRows({ initial, maybe, error, onCount, onEdit }: {
  initial: string[];
  maybe: string[];
  error?: string;
  onCount: (named: number, potential: number) => void;
  /** Rows added, removed or marked „Možno“ change the draft without a change event. */
  onEdit: () => void;
}) {
  const [rows, setRows] = useState(() => (initial.length ? initial : [""]).map((n) => row(n, maybe.includes(n))));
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
    onEdit();
    setRows(next);
    const named = next.filter((r) => r.value.trim());
    onCount(named.length, named.filter((r) => r.maybe).length);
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
      <FieldDescription className="-mt-1">
        Každý človek vo vlastnom riadku. Podľa mien sa odpovede priradia k pozvánke samy, aj keď hosť napíše „Barča“ namiesto „Barbora“. „Možno“
        označí potenciálneho hosťa: do počtov sa zaráta, až keď odpovie, alebo keď označenie zrušíte.
      </FieldDescription>
      <ol ref={list} className="flex flex-col gap-1.5">
        {rows.map((r, i) => (
          <li key={r.key} className="flex items-center gap-1.5">
            <Input
              name="member"
              aria-label={`${i + 1}. meno`}
              placeholder={i === 0 ? "napríklad Ján Novák" : "Meno a priezvisko"}
              autoComplete="off"
              autoCapitalize="words"
              enterKeyHint="next"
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
            {r.maybe && r.value.trim() && <input type="hidden" name="potentialMember" value={r.value} />}
            <Button
              type="button"
              variant="outline"
              aria-pressed={r.maybe}
              aria-label={`${r.value.trim() || `${i + 1}. meno`}: potenciálny hosť`}
              title="Potenciálny hosť: nezaráta sa, kým to nepotvrdíte"
              className="shrink-0 border-dashed text-muted-foreground aria-pressed:border-potential aria-pressed:bg-potential-soft aria-pressed:text-foreground"
              onClick={() => update(rows.map((x, j) => (j === i ? { ...x, maybe: !x.maybe } : x)))}
            >
              <Icon name="userQuestion" data-icon="inline-start" />
              Možno
            </Button>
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

/** One number with − and + buttons. */
function Stepper({ id, name, value, min, max, less, more, onChange, invalid }: {
  id: string;
  name: string;
  value: string;
  min: number;
  max: number;
  less: string;
  more: string;
  onChange: (v: string) => void;
  invalid?: object;
}) {
  const n = Number.parseInt(value, 10) || 0;
  const set = (v: number) => onChange(String(Math.min(max, Math.max(min, v))));
  return (
    <div className="flex w-fit items-center gap-1.5">
      <Button type="button" variant="secondary" size="icon" aria-label={less} disabled={n <= min} onClick={() => set(n - 1)}>
        <Icon name="minus" />
      </Button>
      <Input
        className="w-16 text-center tabular-nums"
        id={id}
        name={name}
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        {...invalid}
      />
      <Button type="button" variant="secondary" size="icon" aria-label={more} disabled={n >= max} onClick={() => set(n + 1)}>
        <Icon name="plus" />
      </Button>
    </div>
  );
}

const places = (n: number) => `${n} ${n === 1 ? "miesto" : n > 1 && n < 5 ? "miesta" : "miest"}`;

/**
 * Places on the invitation: follows the number of names until set by hand (`value` null).
 * Places without a name can be marked potential (`potentialSlots`).
 */
function PlacesField({ p, named, maybeNamed, value, onChange, slots, onSlots, error, slotsError, invalid }: {
  p: string;
  named: number;
  maybeNamed: number;
  value: string | null;
  onChange: (v: string) => void;
  slots: string;
  onSlots: (v: string) => void;
  error: React.ReactNode;
  slotsError: React.ReactNode;
  invalid: object;
}) {
  const shown = value ?? String(Math.max(1, named));
  const n = Number.parseInt(shown, 10) || 0;
  const free = n - named;
  const maybe = Math.min(Math.max(0, free), Number.parseInt(slots, 10) || 0);
  const sure = n - maybeNamed - maybe;
  return (
    <>
      <Field data-invalid={error ? true : undefined}>
        <FieldLabel htmlFor={`${p}-expected`}>Počet miest</FieldLabel>
        <Stepper
          id={`${p}-expected`}
          name="expected"
          value={shown}
          min={1}
          max={INVITE_LIMITS.expectedMax}
          less="O miesto menej"
          more="O miesto viac"
          onChange={onChange}
          invalid={invalid}
        />
        <FieldDescription aria-live="polite">
          {n < 1
            ? "Zadajte počet miest."
            : free > 0
              ? `${places(free)} bez mena, napríklad pre partnera alebo deti.`
              : free < 0
                ? "Menej miest ako mien."
                : "Presne pre ľudí na pozvánke."}
          {n >= 1 && maybeNamed + maybe > 0 && ` Do počtov sa zaráta ${sure}, potenciálnych ${maybeNamed + maybe}.`}
        </FieldDescription>
        {error}
      </Field>
      {free > 0 ? (
        <Field data-invalid={slotsError ? true : undefined}>
          <FieldLabel htmlFor={`${p}-slots`}>Z miest bez mena potenciálne</FieldLabel>
          <Stepper
            id={`${p}-slots`}
            name="potentialSlots"
            value={String(maybe)}
            min={0}
            max={free}
            less="O potenciálne miesto menej"
            more="O potenciálne miesto viac"
            onChange={onSlots}
          />
          <FieldDescription>Napríklad partner, o ktorom ešte neviete. Nezaráta sa, kým za neho nepríde odpoveď.</FieldDescription>
          {slotsError}
        </Field>
      ) : (
        <>
          <input type="hidden" name="potentialSlots" value="0" />
          {slotsError}
        </>
      )}
    </>
  );
}

/**
 * Add or edit one invitation. `fromAnswer` starts a new one with that answer's
 * people, and saving assigns the answer to it.
 */
export function InviteEditor({
  invite,
  fromAnswer,
  groups,
  onDone,
  onDirty,
}: {
  invite?: Invite;
  fromAnswer?: StoredAnswer;
  groups: string[];
  onDone: () => void;
  /** Unsaved edits, for the Drawer's `keep`; see `useDraft`. */
  onDirty?: (dirty: boolean) => void;
}) {
  const draft = useDraft(onDirty);
  // The version the form opened (see DietEditor): a refresh must not move it under an old draft.
  const [openedAt, setOpenedAt] = useState(invite?.updatedAt ?? "");
  const [state, action, pending] = useSave(saveInvite, onDone, true, draft.saved);
  // Our own save that keeps the form open (a note to show) arrives together with the saved
  // row, so from then on the form edits that version; otherwise the next save would conflict.
  const adopted = useRef(state.at);
  useEffect(() => {
    if (state.status !== "saved" || adopted.current === state.at) return;
    adopted.current = state.at;
    setOpenedAt(invite?.updatedAt ?? "");
  }, [state, invite?.updatedAt]);
  const p = invite ? `i-${invite.id}` : fromAnswer ? `i-from-${fromAnswer.id}` : "i-new";
  const startNames = invite?.members ?? (fromAnswer ? (fromAnswer.attending && fromAnswer.party.length ? fromAnswer.party : [fromAnswer.name]) : []);
  const [named, setNamed] = useState(startNames.length);
  const [maybeNamed, setMaybeNamed] = useState(invite?.potentialMembers.length ?? 0);
  const [places, setPlaces] = useState<string | null>(invite ? String(invite.expected) : null);
  const [slots, setSlots] = useState(String(invite?.potentialSlots ?? 0));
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
    <form action={action} noValidate onChange={draft.edit}>
      <input type="hidden" name="id" value={invite?.id ?? ""} />
      <input type="hidden" name="updatedAt" value={openedAt} />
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
            autoComplete="off"
            autoCapitalize="words"
            defaultValue={invite?.household ?? fromAnswer?.name}
            {...invalid("household")}
          />
          <FieldDescription>Ako ju poznáte vy. Hosťom sa nezobrazuje.</FieldDescription>
          {err("household")}
        </Field>
        <FieldSet className="gap-0">
          <FieldLegend variant="label">Pozvánka</FieldLegend>
          <Segmented name="potential" options={potentialOptions} defaultValue={invite?.potential ? "1" : "0"} />
          <FieldDescription className="mt-2">
            Zatiaľ nepozvaní sú v osobitnej tabuľke a nerátajú sa do žiadnych počtov, kým pozvánku nepresuniete medzi aktívne.
          </FieldDescription>
        </FieldSet>
        <MemberRows
          initial={startNames}
          maybe={invite?.potentialMembers ?? []}
          error={state.errors.members}
          onCount={(n, m) => (setNamed(n), setMaybeNamed(m))}
          onEdit={draft.edit}
        />
        <PlacesField
          p={p}
          named={named}
          maybeNamed={maybeNamed}
          value={places}
          onChange={(v) => (draft.edit(), setPlaces(v))}
          slots={slots}
          onSlots={(v) => (draft.edit(), setSlots(v))}
          error={err("expected")}
          slotsError={err("potentialSlots")}
          invalid={invalid("expected")}
        />
        <FieldSeparator />
        <SidePick value={invite?.side ?? "both"} error={state.errors.side} />
        <Field>
          <FieldLabel htmlFor={`${p}-group`}>Skupina</FieldLabel>
          <GroupSelect id={`${p}-group`} groups={groups} value={invite?.group} />
        </Field>
        <Field>
          <FieldLabel htmlFor={`${p}-contact`}>Telefón alebo e-mail</FieldLabel>
          <Input
            id={`${p}-contact`}
            name="contact"
            maxLength={INVITE_LIMITS.contact}
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            defaultValue={invite?.contact}
          />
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
export function BulkInvites({ groups, onDone, onDirty }: { groups: string[]; onDone: () => void; onDirty?: (dirty: boolean) => void }) {
  const draft = useDraft(onDirty);
  const [state, action, pending] = useSave(addInvitesInBulk, onDone, false, draft.saved);
  return (
    <form action={action} noValidate onChange={draft.edit}>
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
        <FieldSet className="gap-0">
          <FieldLegend variant="label">Pozvánky</FieldLegend>
          <Segmented name="potential" options={potentialOptions} defaultValue="0" />
        </FieldSet>
        <Field>
          <FieldLabel htmlFor="bulk-group">Skupina pre všetkých</FieldLabel>
          <GroupSelect id="bulk-group" groups={groups} />
        </Field>
        <Actions pending={pending} label="Pridať všetkých" busy="Pridávam…" onCancel={onDone} />
      </FieldGroup>
    </form>
  );
}
