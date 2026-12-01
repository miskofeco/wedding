"use client";

import { useActionState, useState } from "react";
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
import { Icon } from "./Icon";
import { Notice } from "./PageHead";
import { Segmented } from "./Segmented";

interface Props {
  answer?: StoredAnswer;
  invites: Invite[];
  /** The invite this answer is linked to now (by hand or by name). */
  inviteId?: string | null;
  onDone: () => void;
}

/** Edit an answer, or add one received by phone or in person. */
export function AnswerEditor({ answer, invites, inviteId, onDone }: Props) {
  const [state, action, pending] = useActionState(async (prev: AdminFormState, form: FormData) => {
    const result = await guard(() => saveAnswer(prev, form));
    if (result.status === "saved") onDone();
    return result;
  }, initialAdminState);
  const p = answer ? `e-${answer.id}` : "new";
  const [attending, setAttending] = useState(answer ? answer.attending : true);
  const [guests, setGuests] = useState(answer?.attending ? answer.guests : 1);
  // Names of guests 2…N; the first guest is the person in „Meno a priezvisko“.
  const [names, setNames] = useState(() => Array.from({ length: LIMITS.guestsMax - 1 }, (_, i) => answer?.party?.[i + 1] ?? ""));
  const [kids, setKids] = useState(() => Array.from({ length: LIMITS.guestsMax - 1 }, (_, i) => answer?.kids?.[i + 1] ?? false));
  // One diet per person, the respondent first. An answer from before per-person notes starts with its household text on the respondent.
  const legacy = answer && !answer.diets.some(Boolean) ? answer.dietary.slice(0, LIMITS.diet) : "";
  const [diets, setDiets] = useState(() => Array.from({ length: LIMITS.guestsMax }, (_, i) => answer?.diets?.[i] || (i === 0 ? legacy : "")));
  const [name, setName] = useState(answer?.name ?? "");
  const err = (f: keyof AdminFormState["errors"]) => (state.errors[f] ? <FieldError id={`${p}-${f}-error`}>{state.errors[f]}</FieldError> : null);
  const invalid = (f: keyof AdminFormState["errors"]) =>
    state.errors[f] ? { "aria-invalid": true as const, "aria-describedby": `${p}-${f}-error` } : {};
  const bad = (f: keyof AdminFormState["errors"]) => (state.errors[f] ? true : undefined);

  return (
    <form action={action} noValidate>
      <input type="hidden" name="id" value={answer?.id ?? ""} />
      <input type="hidden" name="updatedAt" value={answer?.updatedAt ?? ""} />
      <FieldGroup>
        {state.status === "error" && <Notice>{state.message}</Notice>}
        <Field data-invalid={bad("name")}>
          <FieldLabel htmlFor={`${p}-name`}>Meno a priezvisko</FieldLabel>
          <Input
            id={`${p}-name`}
            name="name"
            required
            maxLength={LIMITS.name}
            value={name}
            onChange={(e) => setName(e.target.value)}
            {...invalid("name")}
          />
          {err("name")}
        </Field>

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

        {attending && (
          <>
            <Field data-invalid={bad("guests")}>
              <FieldLabel htmlFor={`${p}-guests`}>Počet hostí spolu</FieldLabel>
              <div className="flex w-fit items-center gap-1.5">
                <Button
                  type="button"
                  variant="secondary"
                  size="icon"
                  aria-label="Menej"
                  disabled={guests <= 1}
                  onClick={() => setGuests((g) => Math.max(1, g - 1))}
                >
                  <Icon name="minus" />
                </Button>
                <Input
                  className="w-16 text-center tabular-nums"
                  id={`${p}-guests`}
                  name="guests"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={LIMITS.guestsMax}
                  value={guests}
                  onChange={(e) => setGuests(Math.min(LIMITS.guestsMax, Math.max(1, Number.parseInt(e.target.value, 10) || 1)))}
                  {...invalid("guests")}
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="icon"
                  aria-label="Viac"
                  disabled={guests >= LIMITS.guestsMax}
                  onClick={() => setGuests((g) => Math.min(LIMITS.guestsMax, g + 1))}
                >
                  <Icon name="plus" />
                </Button>
              </div>
              {err("guests")}
            </Field>

            {guests > 1 && (
              <FieldSet className="gap-0">
                <FieldLegend variant="label">Ďalší hostia</FieldLegend>
                <ol className="flex flex-col gap-2">
                  {names.slice(0, guests - 1).map((value, i) => {
                    const field = `party-${i + 2}` as const;
                    return (
                      <li key={field} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1">
                        <label className="sr-only" htmlFor={`${p}-${field}`}>
                          {i + 2}. hosť
                        </label>
                        <Input
                          id={`${p}-${field}`}
                          name="party"
                          required
                          autoComplete="off"
                          placeholder={`${i + 2}. hosť`}
                          maxLength={LIMITS.name}
                          value={value}
                          onChange={(e) => setNames((all) => all.map((x, j) => (j === i ? e.target.value : x)))}
                          {...invalid(field)}
                        />
                        <KidPick
                          field={`kid-${i + 2}`}
                          value={kids[i]}
                          onChange={(kid) => setKids((all) => all.map((k, j) => (j === i ? kid : k)))}
                          guest={value.trim() || `${i + 2}. hosť`}
                        />
                        {state.errors[field] && (
                          <FieldError className="col-span-2" id={`${p}-${field}-error`}>
                            {state.errors[field]}
                          </FieldError>
                        )}
                      </li>
                    );
                  })}
                </ol>
              </FieldSet>
            )}

            <FieldSet className="gap-0">
              <FieldLegend variant="label">Strava a alergie</FieldLegend>
              <ol className="flex flex-col gap-2">
                {diets.slice(0, guests).map((value, i) => {
                  const field = `diet-${i + 1}` as const;
                  const who = (i === 0 ? name : names[i - 1]).trim() || `${i + 1}. hosť`;
                  return (
                    <li key={field} className="flex flex-col gap-1">
                      <label className={guests > 1 ? "text-xs text-muted-foreground" : "sr-only"} htmlFor={`${p}-${field}`}>
                        {who}
                      </label>
                      <Input
                        id={`${p}-${field}`}
                        name={field}
                        autoComplete="off"
                        maxLength={LIMITS.diet}
                        value={value}
                        onChange={(e) => setDiets((all) => all.map((x, j) => (j === i ? e.target.value : x)))}
                        {...invalid(field)}
                      />
                      {err(field)}
                    </li>
                  );
                })}
              </ol>
            </FieldSet>

            <Field>
              <FieldLabel htmlFor={`${p}-stay`}>Záujem o penzión (nezáväzne)</FieldLabel>
              <NativeSelect id={`${p}-stay`} name="stay" defaultValue={answer?.stay ?? ""} className="w-full">
                <NativeSelectOption value="">Neodpovedali</NativeSelectOption>
                <NativeSelectOption value="yes">Áno</NativeSelectOption>
                <NativeSelectOption value="no">Nie</NativeSelectOption>
              </NativeSelect>
            </Field>
          </>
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

        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={pending}>
            {pending ? "Ukladám…" : answer ? "Uložiť zmeny" : "Pridať odpoveď"}
          </Button>
          <Button type="button" variant="outline" onClick={onDone} disabled={pending}>
            Zrušiť
          </Button>
        </div>
      </FieldGroup>
    </form>
  );
}
