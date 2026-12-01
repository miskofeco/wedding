"use client";

import { useActionState } from "react";
import { addInvitesInBulk, saveInvite } from "@/app/admin/actions";
import { initialInviteState, type InviteFormState } from "@/lib/admin";
import { guard } from "./guard";
import { INVITE_GROUPS, INVITE_LIMITS, SIDES, type Invite, type Side } from "@/lib/records";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { Notice } from "./PageHead";
import { Segmented } from "./Segmented";

function useSave(action: (p: InviteFormState, f: FormData) => Promise<InviteFormState>, onDone: () => void) {
  return useActionState(async (prev: InviteFormState, form: FormData) => {
    const r = await guard(() => action(prev, form));
    if (r.status === "saved") onDone();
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

/** Add or edit one invitation. */
export function InviteEditor({ invite, groups, onDone }: { invite?: Invite; groups: string[]; onDone: () => void }) {
  const [state, action, pending] = useSave(saveInvite, onDone);
  const p = invite ? `i-${invite.id}` : "i-new";
  const err = (f: keyof InviteFormState["errors"]) => (state.errors[f] ? <FieldError id={`${p}-${f}-error`}>{state.errors[f]}</FieldError> : null);
  const invalid = (f: keyof InviteFormState["errors"]) =>
    state.errors[f] ? { "aria-invalid": true as const, "aria-describedby": `${p}-${f}-error` } : {};

  return (
    <form action={action} noValidate>
      <input type="hidden" name="id" value={invite?.id ?? ""} />
      <input type="hidden" name="updatedAt" value={invite?.updatedAt ?? ""} />
      <FieldGroup>
        {state.status === "error" && <Notice>{state.message}</Notice>}
        <Field data-invalid={state.errors.household ? true : undefined}>
          <FieldLabel htmlFor={`${p}-household`}>Domácnosť</FieldLabel>
          <Input
            id={`${p}-household`}
            name="household"
            required
            maxLength={INVITE_LIMITS.household}
            placeholder="napríklad Novákovci"
            defaultValue={invite?.household}
            {...invalid("household")}
          />
          {err("household")}
        </Field>
        <Field data-invalid={state.errors.members ? true : undefined}>
          <FieldLabel htmlFor={`${p}-members`}>Mená na pozvánke</FieldLabel>
          <Textarea id={`${p}-members`} name="members" rows={3} defaultValue={invite?.members.join("\n")} {...invalid("members")} />
          <FieldDescription>Jedno meno na riadok. Podľa nich sa odpovede priradia k pozvánke samy.</FieldDescription>
          {err("members")}
        </Field>
        <div className="grid gap-4 sm:grid-cols-[8rem_minmax(0,1fr)]">
          <Field data-invalid={state.errors.expected ? true : undefined}>
            <FieldLabel htmlFor={`${p}-expected`}>Počet pozvaných</FieldLabel>
            <Input
              className="tabular-nums"
              id={`${p}-expected`}
              name="expected"
              type="number"
              inputMode="numeric"
              min={1}
              max={INVITE_LIMITS.expectedMax}
              defaultValue={invite?.expected}
              placeholder="podľa mien"
              {...invalid("expected")}
            />
            {err("expected")}
          </Field>
          <Field>
            <FieldLabel htmlFor={`${p}-group`}>Skupina</FieldLabel>
            <GroupSelect id={`${p}-group`} groups={groups} value={invite?.group} />
          </Field>
        </div>
        <SidePick value={invite?.side ?? "both"} error={state.errors.side} />
        <Field>
          <FieldLabel htmlFor={`${p}-contact`}>Telefón alebo e-mail</FieldLabel>
          <Input id={`${p}-contact`} name="contact" maxLength={INVITE_LIMITS.contact} autoComplete="off" defaultValue={invite?.contact} />
          <FieldDescription>Na pripomienku cez SMS alebo e-mail.</FieldDescription>
        </Field>
        <Field>
          <FieldLabel htmlFor={`${p}-note`}>Poznámka</FieldLabel>
          <Textarea id={`${p}-note`} name="note" rows={2} maxLength={INVITE_LIMITS.note} defaultValue={invite?.note} />
        </Field>
        <Actions pending={pending} label={invite ? "Uložiť zmeny" : "Pridať pozvánku"} busy="Ukladám…" onCancel={onDone} />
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
