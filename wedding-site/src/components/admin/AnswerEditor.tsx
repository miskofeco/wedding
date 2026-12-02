"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { saveAnswer } from "@/app/admin/actions";
import { initialAdminState, type AdminFormState } from "@/lib/admin";
import { guard } from "./guard";
import { LIMITS } from "@/lib/rsvp";
import type { Invite, StoredAnswer } from "@/lib/records";
import { KidPick } from "../KidPick";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { ActionBar } from "./Drawer";
import { Icon } from "./Icon";
import { useDraft } from "./InviteForms";
import { Notice } from "./PageHead";
import { Segmented } from "./Segmented";

interface Props {
  answer?: StoredAnswer;
  invites: Invite[];
  /** The invite this answer is linked to now (by hand or by name). */
  inviteId?: string | null;
  onDone: () => void;
  /** Unsaved edits, for the Drawer's `keep`; see `useDraft`. */
  onDirty?: (dirty: boolean) => void;
}

let rowSeq = 0;
interface GuestRow {
  key: number;
  name: string;
  kid: boolean;
  diet: string;
}
const guestRow = (name = "", kid = false, diet = ""): GuestRow => ({ key: ++rowSeq, name, kid, diet });

/** Enter in a short field moves on to the next field (the next guest's name) instead of saving the whole form. */
export function nextField(e: React.KeyboardEvent<HTMLInputElement>) {
  if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
  e.preventDefault();
  const fields = [...(e.currentTarget.form?.elements ?? [])].filter(
    (f): f is HTMLElement => f instanceof HTMLElement && f.matches("input:not([type=hidden], [type=radio], :disabled), select, textarea"),
  );
  fields[fields.indexOf(e.currentTarget) + 1]?.focus();
}

/** Edit an answer, or add one received by phone or in person. */
export function AnswerEditor({ answer, invites, inviteId, onDone, onDirty }: Props) {
  const draft = useDraft(onDirty);
  // The version the editor opened, not the latest props: a refresh while it's open (coming
  // back to the app) must not let an old draft overwrite someone else's newer save.
  const [openedAt] = useState(answer?.updatedAt ?? "");
  const [state, action, pending] = useActionState(async (prev: AdminFormState, form: FormData) => {
    const result = await guard(() => saveAnswer(prev, form));
    if (result.status === "saved") {
      draft.saved();
      onDone();
    }
    return result;
  }, initialAdminState);
  const p = answer ? `e-${answer.id}` : "new";
  const [attending, setAttending] = useState(answer ? answer.attending : true);
  // An answer from before per-person notes starts with its household text on the respondent.
  const legacy = answer && !answer.diets.some(Boolean) ? answer.dietary.slice(0, LIMITS.diet) : "";
  // Everyone coming, the respondent first; field names follow the position, so removing a row never shifts another's details.
  const [rows, setRows] = useState<GuestRow[]>(() => {
    const party = answer?.attending && answer.party.length ? answer.party : [answer?.name ?? ""];
    return party.map((n, i) => guestRow(i === 0 ? (answer?.name ?? n) : n, answer?.kids?.[i] ?? false, answer?.diets?.[i] || (i === 0 ? legacy : "")));
  });
  const list = useRef<HTMLOListElement>(null);
  const err = (f: keyof AdminFormState["errors"]) => (state.errors[f] ? <FieldError id={`${p}-${f}-error`}>{state.errors[f]}</FieldError> : null);
  const invalid = (f: keyof AdminFormState["errors"]) =>
    state.errors[f] ? { "aria-invalid": true as const, "aria-describedby": `${p}-${f}-error` } : {};
  const bad = (f: keyof AdminFormState["errors"]) => (state.errors[f] ? true : undefined);

  const set = (i: number, patch: Partial<GuestRow>) => setRows((all) => all.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  // Adding or removing a guest changes the draft without a change event.
  // The row to focus once the list has rendered (a new row, or the neighbour of a removed one).
  const focusAt = useRef<number | null>(null);
  const focusName = (i: number) => {
    focusAt.current = i;
  };
  useEffect(() => {
    if (focusAt.current === null) return;
    list.current?.querySelectorAll<HTMLInputElement>("[data-guest-name]")[focusAt.current]?.focus();
    focusAt.current = null;
  }, [rows]);
  const add = () => {
    if (rows.length >= LIMITS.guestsMax) return;
    draft.edit();
    setRows((all) => [...all, guestRow()]);
    focusName(rows.length);
  };
  const remove = (i: number) => {
    draft.edit();
    setRows((all) => all.filter((_, j) => j !== i));
    focusName(i - 1);
  };
  const shown = attending ? rows : rows.slice(0, 1);
  const kids = rows.filter((r) => r.kid).length;

  return (
    <form action={action} noValidate onChange={draft.edit}>
      <input type="hidden" name="id" value={answer?.id ?? ""} />
      <input type="hidden" name="updatedAt" value={openedAt} />
      <input type="hidden" name="guests" value={attending ? rows.length : ""} />
      <FieldGroup>
        {state.status === "error" && <Notice>{state.message}</Notice>}

        <FieldSet className="gap-0">
          <FieldLegend variant="label">Príde?</FieldLegend>
          <Segmented
            name="attending"
            value={attending ? "yes" : "no"}
            onChange={(v) => setAttending(v === "yes")}
            options={[
              { value: "yes", label: "Áno, príde" },
              { value: "no", label: "Nie" },
            ]}
          />
          {err("attending")}
        </FieldSet>

        <FieldSet className="gap-2">
          <div className="flex items-baseline justify-between gap-3">
            <FieldLegend variant="label" className="mb-0">
              {attending ? "Kto príde" : "Kto odpovedá"}
            </FieldLegend>
            {attending && (
              <span className="text-xs text-muted-foreground tabular-nums" aria-live="polite">
                {rows.length} {rows.length === 1 ? "hosť" : rows.length < 5 ? "hostia" : "hostí"}
                {kids > 0 && `, z toho ${kids} ${kids === 1 ? "dieťa" : kids < 5 ? "deti" : "detí"}`}
              </span>
            )}
          </div>
          <ol ref={list} className="flex flex-col gap-2">
            {shown.map((r, i) => {
              const n = i + 1;
              const nameField = i === 0 ? "name" : (`party-${n}` as const);
              const dietField = `diet-${n}` as const;
              const who = r.name.trim() || (i === 0 ? "Odpovedajúci" : `${n}. hosť`);
              return (
                <li key={r.key} className="flex flex-col gap-2 rounded-lg bg-background p-3" aria-label={who}>
                  <div className="flex items-center gap-1.5">
                    <Field data-invalid={bad(nameField)} className="min-w-0 flex-1 gap-1">
                      <FieldLabel htmlFor={`${p}-${nameField}`} className="text-xs text-muted-foreground">
                        {i === 0 ? "Meno a priezvisko (odpovedá)" : `${n}. hosť`}
                      </FieldLabel>
                      <Input
                        data-guest-name=""
                        id={`${p}-${nameField}`}
                        name={i === 0 ? "name" : "party"}
                        required
                        autoComplete="off"
                        autoCapitalize="words"
                        enterKeyHint="next"
                        maxLength={LIMITS.name}
                        placeholder={i === 0 ? "napríklad Ján Novák" : "Meno a priezvisko"}
                        value={r.name}
                        onChange={(e) => set(i, { name: e.target.value })}
                        onKeyDown={(e) => {
                          if (!attending) return nextField(e);
                          if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
                          e.preventDefault();
                          if (i < rows.length - 1) list.current?.querySelectorAll<HTMLInputElement>("[data-guest-name]")[i + 1]?.focus();
                          else if (r.name.trim()) add();
                        }}
                        {...invalid(nameField)}
                      />
                    </Field>
                    {i > 0 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="mt-5 text-muted-foreground"
                        aria-label={`Odstrániť ${who}`}
                        onClick={() => remove(i)}
                      >
                        <Icon name="userRemove" />
                      </Button>
                    )}
                  </div>
                  {err(nameField)}
                  {attending && (
                    <div className="flex flex-wrap items-center gap-2">
                      <KidPick field={`kid-${n}`} value={r.kid} onChange={(kid) => set(i, { kid })} guest={who} />
                      <label className="sr-only" htmlFor={`${p}-${dietField}`}>
                        {who}: strava a alergie
                      </label>
                      <Input
                        className="min-w-0 flex-1 basis-48"
                        id={`${p}-${dietField}`}
                        name={dietField}
                        autoComplete="off"
                        enterKeyHint="next"
                        maxLength={LIMITS.diet}
                        placeholder="Strava, alergie (nepovinné)"
                        value={r.diet}
                        onChange={(e) => set(i, { diet: e.target.value })}
                        onKeyDown={nextField}
                        {...invalid(dietField)}
                      />
                    </div>
                  )}
                  {attending && err(dietField)}
                </li>
              );
            })}
          </ol>
          {attending && (
            <Button type="button" variant="outline" className="w-fit" onClick={add} disabled={rows.length >= LIMITS.guestsMax}>
              <Icon name="userAdd" data-icon="inline-start" />
              {rows.length >= LIMITS.guestsMax ? `Najviac ${LIMITS.guestsMax} hostí` : "Pridať hosťa"}
            </Button>
          )}
          {err("guests")}
        </FieldSet>

        {attending && (
          <Field>
            <FieldLabel htmlFor={`${p}-stay`}>Záujem o penzión (nezáväzne)</FieldLabel>
            <NativeSelect id={`${p}-stay`} name="stay" defaultValue={answer?.stay ?? ""} className="w-full">
              <NativeSelectOption value="">Neodpovedali</NativeSelectOption>
              <NativeSelectOption value="yes">Áno</NativeSelectOption>
              <NativeSelectOption value="no">Nie</NativeSelectOption>
            </NativeSelect>
          </Field>
        )}

        <Field data-invalid={bad("message")}>
          <FieldLabel htmlFor={`${p}-message`}>Odkaz</FieldLabel>
          <Textarea id={`${p}-message`} name="message" rows={3} maxLength={LIMITS.message} defaultValue={answer?.message} {...invalid("message")} />
          {err("message")}
        </Field>

        <Field>
          <FieldLabel htmlFor={`${p}-invite`}>Pozvánka</FieldLabel>
          <NativeSelect id={`${p}-invite`} name="invite" defaultValue={answer?.inviteId ?? ""} className="w-full">
            <NativeSelectOption value="">
              {inviteId && !answer?.inviteId ? `Podľa mena (${invites.find((i) => i.id === inviteId)?.household ?? "?"})` : "Podľa mena"}
            </NativeSelectOption>
            {invites.map((i) => (
              <NativeSelectOption key={i.id} value={i.id}>
                {i.household}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          <FieldDescription>Ak sa meno nezhoduje s pozvánkou, priraďte ju tu.</FieldDescription>
        </Field>

        <ActionBar>
          <Button type="button" variant="outline" onClick={onDone} disabled={pending}>
            Zrušiť
          </Button>
          <Button type="submit" disabled={pending}>
            {pending ? "Ukladám…" : answer ? "Uložiť zmeny" : "Pridať odpoveď"}
          </Button>
        </ActionBar>
      </FieldGroup>
    </form>
  );
}
