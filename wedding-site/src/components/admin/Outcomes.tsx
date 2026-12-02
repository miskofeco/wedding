"use client";

// The couple's decisions on what the counts can't settle alone: a review marked
// as settled, a person not counted, an answer restored or chosen over others.
// Each is one tap and can be undone; the page refreshes with the new counts.
import { useActionState } from "react";
import { countPerson, keepAnswer, settleReview } from "@/app/admin/actions";
import { initialAdminState, type AdminFormState } from "@/lib/admin";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field";
import { Icon, type IconName } from "./Icon";
import { toast } from "./Toast";

function OneTap({
  action,
  fields,
  label,
  hint,
  icon,
  done,
  variant = "outline",
}: {
  action: (prev: AdminFormState, form: FormData) => Promise<AdminFormState>;
  fields: Record<string, string>;
  label: string;
  /** Read by screen readers after the label: whom or what it is about. */
  hint?: string;
  icon?: IconName;
  /** Said in a toast once it's saved: the row usually moves or disappears, so say what happened. */
  done: string;
  variant?: "default" | "outline" | "ghost";
}) {
  // The toast text is the one shown when tapped: after the save the props flip
  // („Nepočítať“ becomes „Počítať“), and a later refresh must not toast again.
  const [state, dispatch, pending] = useActionState(async (prev: AdminFormState, form: FormData) => {
    const result = await action(prev, form);
    if (result.status === "saved") toast(done);
    return result;
  }, initialAdminState);
  return (
    <form action={dispatch} className="inline-flex flex-col items-start gap-1" onClick={(e) => e.stopPropagation()}>
      {Object.entries(fields).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <Button type="submit" size="sm" variant={variant} disabled={pending} aria-busy={pending || undefined}>
        {icon && <Icon name={icon} data-icon="inline-start" />}
        {pending ? "Ukladám…" : label}
        {hint && <span className="sr-only"> {hint}</span>}
      </Button>
      {state.status === "error" && <FieldError>{state.message}</FieldError>}
    </form>
  );
}

/** „Označiť ako vyriešené“ (or `undo`: back on the list). The server settles it as the data stands now. */
export function SettleReview({ reviewKey, undo = false, label, hint }: { reviewKey: string; undo?: boolean; label?: string; hint?: string }) {
  return (
    <OneTap
      action={settleReview}
      fields={undo ? { key: reviewKey, undo: "1" } : { key: reviewKey }}
      label={label ?? (undo ? "Vrátiť na kontrolu" : "Označiť ako vyriešené")}
      hint={hint}
      icon={undo ? "undo" : "check"}
      done={undo ? "Vrátené na kontrolu" : "Označené ako vyriešené"}
      variant="ghost"
    />
  );
}

/** „Nepočítať“ one person of an answer, or count them again. */
export function CountPerson({ answerId, name, counted, variant = "ghost" }: { answerId: string; name: string; counted: boolean; variant?: "outline" | "ghost" }) {
  return (
    <OneTap
      action={countPerson}
      fields={{ id: answerId, name, count: counted ? "0" : "1" }}
      label={counted ? "Nepočítať" : "Počítať"}
      hint={name}
      icon={counted ? "userRemove" : "userAdd"}
      done={counted ? `${name} sa nepočíta` : `${name} sa znova počíta`}
      variant={variant}
    />
  );
}

/** „Vrátiť“ a replaced answer, or (`only`) „Ponechať túto“ and set the invitation's other answers aside. */
export function KeepAnswer({ answerId, only = false, hint }: { answerId: string; only?: boolean; hint?: string }) {
  return (
    <OneTap
      action={keepAnswer}
      fields={only ? { id: answerId, only: "1" } : { id: answerId }}
      label={only ? "Ponechať túto" : "Vrátiť"}
      hint={hint}
      icon={only ? "check" : "undo"}
      done={only ? "Ponechaná táto odpoveď" : "Odpoveď vrátená"}
      variant={only ? "outline" : "ghost"}
    />
  );
}
