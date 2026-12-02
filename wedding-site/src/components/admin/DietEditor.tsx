"use client";

import { useActionState, useId, useState } from "react";
import { saveGuestDiet } from "@/app/admin/actions";
import { initialAdminState, type AdminFormState } from "@/lib/admin";
import { DIET_CHIPS, readDiet } from "@/lib/diet";
import { LIMITS } from "@/lib/rsvp";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { DietMarks } from "./DietMarks";
import { guard } from "./guard";
import { Icon } from "./Icon";
import { Notice } from "./PageHead";

const items = (text: string) =>
  text
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

/**
 * Add, change or remove one guest's diet or allergy note, right in the guest list. The same quick
 * choices as the RSVP form, free text, and a preview of the marks the kitchen will see.
 * Saves only this person's note; the rest of the answer stays as the guest sent it.
 */
export function DietEditor({ answerId, slot, version, name, diet }: { answerId: string; slot: number; version: string; name: string; diet: string }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(diet);
  const fieldId = useId();
  const [state, action, pending] = useActionState(async (prev: AdminFormState, form: FormData) => {
    const result = await guard(() => saveGuestDiet(prev, form));
    if (result.status === "saved") setOpen(false);
    return result;
  }, initialAdminState);

  const has = (d: string) => items(text).some((i) => i.toLowerCase() === d);
  const toggle = (d: string) => setText((t) => (has(d) ? items(t).filter((i) => i.toLowerCase() !== d) : [...items(t), d]).join(", "));
  const preview = readDiet(text);
  const hadNote = diet.trim() !== "";

  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        // Each opening starts from what is saved, not from an abandoned draft.
        if (o) setText(diet);
      }}
    >
      <PopoverTrigger asChild>
        <Button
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
          <input type="hidden" name="id" value={answerId} />
          <input type="hidden" name="slot" value={slot} />
          <input type="hidden" name="updatedAt" value={version} />
          <div className="flex flex-col gap-0.5">
            <label htmlFor={fieldId} className="text-[0.8125rem] font-semibold">
              Strava a alergie
            </label>
            <p className="text-xs text-muted-foreground">{name}</p>
          </div>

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
            <Textarea
              id={fieldId}
              name="diet"
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={LIMITS.diet}
              rows={2}
              placeholder="Napríklad alergia na orechy"
              autoFocus
              className="min-h-14 bg-card"
            />
            <p className="self-end text-[0.6875rem] text-muted-foreground tabular-nums">
              {text.length}/{LIMITS.diet}
            </p>
          </div>

          <div className="flex flex-col gap-1.5 rounded-lg bg-muted/60 p-2.5">
            <p className="text-[0.6875rem] font-semibold text-muted-foreground">Kuchyňa uvidí</p>
            {preview.noted ? <DietMarks diet={preview} /> : <p className="text-xs">Bežné menu bez úprav</p>}
          </div>

          {state.status === "error" && <Notice>{state.message}</Notice>}

          <div className="flex flex-wrap items-center gap-2">
            {hadNote && (
              <Button
                type="submit"
                name="clear"
                value="1"
                variant="ghost"
                size="sm"
                disabled={pending}
                className="adm-press -ml-2 text-destructive hover:text-destructive max-md:min-h-11"
              >
                <Icon name="trash" data-icon="inline-start" />
                Odstrániť
              </Button>
            )}
            <div className="ml-auto flex gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setOpen(false)} className="adm-press max-md:min-h-11">
                Zrušiť
              </Button>
              <Button type="submit" size="sm" disabled={pending || text.trim() === diet.trim()} className="adm-press max-md:min-h-11">
                {pending && <Icon name="loader" className="adm-spin" data-icon="inline-start" />}
                Uložiť
              </Button>
            </div>
          </div>
        </form>
      </PopoverContent>
    </Popover>
  );
}
