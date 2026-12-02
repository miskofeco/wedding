"use client";

import { useActionState, useId, useRef, useState } from "react";
import { saveGuestDiet } from "@/app/admin/actions";
import { initialAdminState, type AdminFormState } from "@/lib/admin";
import { DIET_CHIPS, readDiet } from "@/lib/diet";
import { LIMITS } from "@/lib/rsvp";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "cn";
import { DietMarks } from "./DietMarks";
import { ActionBar, Drawer } from "./Drawer";
import { guard } from "./guard";
import { Icon } from "./Icon";
import { Notice } from "./PageHead";
import { toast } from "./Toast";

const items = (text: string) =>
  text
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

/** The same width as the `phone:` variant: below it the editor opens as a sheet, not a popover. */
const PHONE = "screen and (width < 48rem)";

/**
 * Add, change or remove one guest's diet or allergy note, right in the guest list. The same quick
 * choices as the RSVP form, free text, and a preview of the marks the kitchen will see.
 * Saves only this person's note; the rest of the answer stays as the guest sent it.
 * A popover beside the row on wide screens; on phones a sheet, so the keyboard and the chips
 * have room and nothing opens the keyboard before the person taps the field.
 */
export function DietEditor({ answerId, slot, version, name, diet }: { answerId: string; slot: number; version: string; name: string; diet: string }) {
  // Decided when it opens, so the server render and every row stay the same and no listener runs per row.
  const [mode, setMode] = useState<"popover" | "sheet" | null>(null);
  const [text, setText] = useState(diet);
  // The version the editor opened, not the latest props: a refresh while it's open (coming
  // back to the app) must not let an old draft overwrite someone else's newer save.
  const [openedAt, setOpenedAt] = useState(version);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const fieldId = useId();
  const [state, action, pending] = useActionState(async (prev: AdminFormState, form: FormData) => {
    const result = await guard(() => saveGuestDiet(prev, form));
    if (result.status === "saved") {
      setMode(null);
      toast(form.get("clear") ? "Strava odstránená" : "Uložené");
    }
    return result;
  }, initialAdminState);

  const has = (d: string) => items(text).some((i) => i.toLowerCase() === d);
  const toggle = (d: string) => setText((t) => (has(d) ? items(t).filter((i) => i.toLowerCase() !== d) : [...items(t), d]).join(", "));
  const preview = readDiet(text);
  const hadNote = diet.trim() !== "";
  const changed = text.trim() !== diet.trim();
  const sheet = mode === "sheet";
  const close = () => setMode(null);

  const hidden = (
    <>
      <input type="hidden" name="id" value={answerId} />
      <input type="hidden" name="slot" value={slot} />
      <input type="hidden" name="updatedAt" value={openedAt} />
    </>
  );

  const fields = (
    <>
      <div className="flex flex-wrap gap-1" role="group" aria-label="Časté možnosti">
        {DIET_CHIPS.map((d) => (
          <Button
            key={d}
            type="button"
            variant={has(d) ? "default" : "outline"}
            size="sm"
            aria-pressed={has(d)}
            onClick={() => toggle(d)}
            className="adm-press rounded-full max-md:min-h-11"
          >
            {has(d) && <Icon name="check" data-icon="inline-start" />}
            {d}
          </Button>
        ))}
      </div>

      <div className="flex flex-col gap-1">
        {sheet && (
          <label htmlFor={fieldId} className="text-xs font-medium">
            Poznámka pre kuchyňu
          </label>
        )}
        <Textarea
          id={fieldId}
          name="diet"
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={LIMITS.diet}
          rows={2}
          placeholder="Napríklad alergia na orechy"
          // The popover is a quick edit at the keyboard; the sheet waits for a tap, so the keyboard doesn't cover the chips.
          autoFocus={!sheet}
          className="min-h-14 bg-card"
        />
        <p className="self-end text-xs text-muted-foreground tabular-nums">
          {text.length}/{LIMITS.diet}
        </p>
      </div>

      <div className="flex flex-col gap-1.5 rounded-lg bg-muted/60 p-2.5">
        <p className="text-xs font-semibold text-muted-foreground">Kuchyňa uvidí</p>
        {preview.noted ? <DietMarks diet={preview} /> : <p className="text-xs">Bežné menu bez úprav</p>}
      </div>

      {state.status === "error" && <Notice>{state.message}</Notice>}
    </>
  );

  const remove = hadNote && (
    <Button
      type="submit"
      name="clear"
      value="1"
      variant="ghost"
      size="sm"
      disabled={pending}
      className={cn("adm-press text-destructive hover:text-destructive max-md:min-h-11", !sheet && "-ml-2")}
    >
      <Icon name="trash" data-icon="inline-start" />
      Odstrániť
    </Button>
  );
  const cancel = (
    <Button type="button" variant="outline" size="sm" onClick={close} className="adm-press max-md:min-h-11">
      Zrušiť
    </Button>
  );
  const submit = (
    <Button type="submit" size="sm" disabled={pending || !changed} className="adm-press max-md:min-h-11">
      {pending && <Icon name="loader" className="adm-spin" data-icon="inline-start" />}
      Uložiť
    </Button>
  );

  return (
    <>
      <Popover
        open={mode === "popover"}
        onOpenChange={(o) => {
          if (!o) return close();
          // Each opening starts from what is saved, not from an abandoned draft.
          setText(diet);
          setOpenedAt(version);
          setMode(window.matchMedia(PHONE).matches ? "sheet" : "popover");
        }}
      >
        <PopoverTrigger asChild>
          <Button
            ref={triggerRef}
            type="button"
            variant="ghost"
            size={hadNote ? "icon-sm" : "sm"}
            className={cn("adm-noprint adm-press shrink-0 text-muted-foreground hover:text-foreground max-md:min-h-11", hadNote && "max-md:min-w-11")}
            aria-label={hadNote ? `Upraviť stravu: ${name}` : `Pridať stravu: ${name}`}
          >
            <Icon name={hadNote ? "edit" : "plus"} data-icon={hadNote ? undefined : "inline-start"} />
            {!hadNote && "Pridať"}
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" collisionPadding={16} className="w-[min(22rem,calc(100vw-2rem))] gap-0 p-0">
          <form action={action} className="flex flex-col gap-3 p-3">
            {hidden}
            <div className="flex flex-col gap-0.5">
              <label htmlFor={fieldId} className="text-[0.8125rem] font-semibold">
                Strava a alergie
              </label>
              <p className="text-xs text-muted-foreground">{name}</p>
            </div>
            {fields}
            <div className="flex flex-wrap items-center gap-2">
              {remove}
              <div className="ml-auto flex gap-2">
                {cancel}
                {submit}
              </div>
            </div>
          </form>
        </PopoverContent>
      </Popover>

      {/* Phones: the same editor in a sheet. A changed draft keeps it open against a stray swipe. */}
      <Drawer open={sheet} onClose={close} title="Strava a alergie" sub={name} keep={changed} returnFocus={triggerRef}>
        <form action={action} className="flex flex-col gap-4">
          {hidden}
          {fields}
          <ActionBar>
            {remove && <ActionBar.Danger>{remove}</ActionBar.Danger>}
            {cancel}
            {submit}
          </ActionBar>
        </form>
      </Drawer>
    </>
  );
}
