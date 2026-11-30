"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field";
import { Icon } from "./Icon";

type State = { status: string; message?: string; at: number };

/** A delete that asks once, inline: „Vymazať“ → „Naozaj?“ with yes / no. */
export function ConfirmDelete({
  id,
  what,
  action,
  initial,
  onDone,
}: {
  id: string;
  /** What is deleted, for the question and screen readers, e.g. „odpoveď Jana Nováková“. */
  what: string;
  /** A method signature, so actions with a narrower state type fit. */
  action(prev: State, form: FormData): Promise<State>;
  initial: State;
  onDone: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const [state, run, pending] = useActionState(async (prev: State, form: FormData) => {
    const r = await action(prev, form);
    if (r.status === "saved") onDone();
    return r;
  }, initial);

  if (!confirming) {
    return (
      <Button type="button" variant="destructive" onClick={() => setConfirming(true)}>
        <Icon name="trash" data-icon="inline-start" />
        Vymazať<span className="sr-only"> {what}</span>
      </Button>
    );
  }
  return (
    <form
      action={run}
      className="flex flex-wrap items-center gap-2 rounded-md bg-declined-soft py-1 pr-1 pl-3 text-xs font-medium"
      role="group"
      aria-label={`Vymazať ${what}`}
    >
      <input type="hidden" name="id" value={id} />
      <span>Naozaj vymazať {what}?</span>
      <Button type="submit" className="bg-destructive text-primary-foreground hover:bg-destructive/90" disabled={pending}>
        {pending ? "Mažem…" : "Áno, vymazať"}
      </Button>
      <Button type="button" variant="ghost" onClick={() => setConfirming(false)} disabled={pending}>
        Nie
      </Button>
      {state.status === "error" && <FieldError className="basis-full">{state.message}</FieldError>}
    </form>
  );
}
