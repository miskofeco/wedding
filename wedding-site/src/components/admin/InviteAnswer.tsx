"use client";

// „Zapísať odpoveď“ from the guest list: an answer for one invitation, filled with
// its names, each person Áno or Nie. For a phone call, or to close a household that
// never replied. Saved as an answer added by hand, assigned to the invitation.
import { useActionState, useState } from "react";
import { saveAnswer } from "@/app/admin/actions";
import { initialAdminState, type AdminFormState } from "@/lib/admin";
import { LIMITS } from "@/lib/rsvp";
import type { Invite } from "@/lib/records";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ActionBar } from "./Drawer";
import { guard } from "./guard";
import { nextField } from "./AnswerEditor";
import { Icon } from "./Icon";
import { useDraft } from "./InviteForms";
import { Notice } from "./PageHead";
import { Segmented } from "./Segmented";

let seq = 0;
interface Row {
  key: number;
  name: string;
  coming: boolean;
  kid: boolean;
}
const row = (name = "", coming = true): Row => ({ key: ++seq, name, coming, kid: false });

export function InviteAnswer({ invite, onDone, onDirty }: { invite: Invite; onDone: () => void; onDirty?: (dirty: boolean) => void }) {
  const draft = useDraft(onDirty);
  const [state, action, pending] = useActionState(async (prev: AdminFormState, form: FormData) => {
    const result = await guard(() => saveAnswer(prev, form));
    if (result.status === "saved") {
      draft.saved();
      onDone();
    }
    return result;
  }, initialAdminState);
  const [rows, setDraftRows] = useState<Row[]>(() => (invite.members.length ? invite.members : [invite.household]).slice(0, LIMITS.guestsMax).map((n) => row(n)));
  // Every change to the rows is an edit, the buttons that set them all included.
  const setRows: typeof setDraftRows = (next) => (draft.edit(), setDraftRows(next));
  const set = (i: number, patch: Partial<Row>) => setRows((all) => all.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  // Everyone saying yes goes on the answer, the first of them answering; with nobody, the first name says no.
  const coming = rows.filter((r) => r.coming && r.name.trim());
  const respondent = coming[0] ?? rows.find((r) => r.name.trim());
  const others = coming.slice(1);
  const p = `ia-${invite.id}`;

  return (
    <form action={action} noValidate onChange={draft.edit}>
      <input type="hidden" name="invite" value={invite.id} />
      <input type="hidden" name="name" value={respondent?.name.trim() ?? ""} />
      <input type="hidden" name="attending" value={coming.length ? "yes" : "no"} />
      <input type="hidden" name="guests" value={coming.length || ""} />
      {/* The first person coming answers; a child does when only the children come. */}
      {coming[0]?.kid && <input type="hidden" name="kid-1" value="kid" />}
      {others.map((r, i) => (
        <span key={r.key} hidden>
          <input type="hidden" name="party" value={r.name.trim()} />
          <input type="hidden" name={`kid-${i + 2}`} value={r.kid ? "kid" : "adult"} />
        </span>
      ))}
      <FieldGroup>
        {state.status === "error" && <Notice>{state.message}</Notice>}
        {state.status === "invalid" && <Notice>Skontrolujte mená: každý, kto príde, potrebuje meno.</Notice>}
        <FieldSet className="gap-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <FieldLegend variant="label" className="mb-0">
              Kto príde
            </FieldLegend>
            <span className="flex flex-wrap gap-1 max-md:gap-2 touch:gap-2">
              <Button type="button" size="sm" variant="ghost" onClick={() => setRows((all) => all.map((r) => ({ ...r, coming: true })))}>
                Všetci áno
              </Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => setRows((all) => all.map((r) => ({ ...r, coming: false })))}>
                Nikto nepríde
              </Button>
            </span>
          </div>
          <ol className="flex flex-col gap-2">
            {rows.map((r, i) => {
              const who = r.name.trim() || `${i + 1}. hosť`;
              return (
                <li key={r.key} className="flex flex-col gap-2 rounded-lg bg-background p-3" aria-label={who}>
                  <div className="flex items-end gap-1.5">
                    <Field className="min-w-0 flex-1 gap-1">
                      <FieldLabel htmlFor={`${p}-${r.key}`} className="text-xs text-muted-foreground">
                        {i + 1}. hosť
                      </FieldLabel>
                      <Input
                        id={`${p}-${r.key}`}
                        autoComplete="off"
                        autoCapitalize="words"
                        enterKeyHint="next"
                        maxLength={LIMITS.name}
                        placeholder="Meno a priezvisko"
                        value={r.name}
                        onChange={(e) => set(i, { name: e.target.value })}
                        onKeyDown={nextField}
                      />
                    </Field>
                    {i >= invite.members.length && i > 0 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="text-muted-foreground"
                        aria-label={`Odstrániť ${who}`}
                        onClick={() => setRows((all) => all.filter((_, j) => j !== i))}
                      >
                        <Icon name="userRemove" />
                      </Button>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Segmented
                      name={`${p}-reply-${r.key}`}
                      label={`${who}: príde?`}
                      value={r.coming ? "yes" : "no"}
                      onChange={(v) => set(i, { coming: v === "yes" })}
                      options={[
                        { value: "yes", label: "Áno" },
                        { value: "no", label: "Nie" },
                      ]}
                    />
                    {r.coming && (
                      <Segmented
                        name={`${p}-age-${r.key}`}
                        label={`${who}: dospelý alebo dieťa`}
                        value={r.kid ? "kid" : "adult"}
                        onChange={(v) => set(i, { kid: v === "kid" })}
                        options={[
                          { value: "adult", label: "Dospelý" },
                          { value: "kid", label: "Dieťa" },
                        ]}
                      />
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
          <Button
            type="button"
            variant="outline"
            className="w-fit"
            disabled={rows.length >= LIMITS.guestsMax}
            onClick={() => setRows((all) => [...all, row()])}
          >
            <Icon name="userAdd" data-icon="inline-start" />
            Pridať hosťa
          </Button>
          <FieldDescription>
            {coming.length
              ? `Príde ${coming.length} z ${rows.length}. Odpovedá ${respondent?.name.trim()}.`
              : "Nikto nepríde: uloží sa odpoveď „nie“."}
          </FieldDescription>
        </FieldSet>
        <Field>
          <FieldLabel htmlFor={`${p}-message`}>Poznámka</FieldLabel>
          <Textarea id={`${p}-message`} name="message" rows={2} maxLength={LIMITS.message} placeholder="Napríklad: volali sme 12. 5." />
          {state.errors.message && <FieldError>{state.errors.message}</FieldError>}
        </Field>
        <ActionBar>
          <Button type="button" variant="outline" onClick={onDone} disabled={pending}>
            Zrušiť
          </Button>
          <Button type="submit" disabled={pending || !respondent}>
            {pending ? "Ukladám…" : "Uložiť odpoveď"}
          </Button>
        </ActionBar>
      </FieldGroup>
    </form>
  );
}
