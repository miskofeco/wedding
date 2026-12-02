"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field";
import { Icon } from "./Icon";
import { InlineConfirm } from "./InlineConfirm";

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
    <InlineConfirm
      action={run}
      label={`Vymazať ${what}`}
      question={`Naozaj vymazať ${what}?`}
      confirm="Áno, vymazať"
      busy="Mažem…"
      pending={pending}
      onCancel={() => setConfirming(false)}
      footer={state.status === "error" && <FieldError className="basis-full">{state.message}</FieldError>}
    >
      <input type="hidden" name="id" value={id} />
    </InlineConfirm>
  );
}
