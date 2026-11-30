"use client";

import { useActionState } from "react";
import { assignInvite } from "@/app/admin/actions";
import { initialAdminState } from "@/lib/admin";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field";

/**
 * One tap to link an answer to an invitation (or, with `inviteId` null, to let
 * the names decide again). The page refreshes with the new counts once saved.
 */
export function AssignInvite({
  answerId,
  inviteId,
  label,
  hint,
  quiet = false,
}: {
  answerId: string;
  inviteId: string | null;
  label: string;
  /** Read by screen readers after the label, e.g. which household. */
  hint?: string;
  quiet?: boolean;
}) {
  const [state, action, pending] = useActionState(assignInvite, initialAdminState);
  return (
    <form action={action} className="inline-flex flex-wrap items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
      <input type="hidden" name="id" value={answerId} />
      <input type="hidden" name="invite" value={inviteId ?? ""} />
      <Button type="submit" size="sm" variant={quiet ? "ghost" : "outline"} disabled={pending} aria-busy={pending || undefined}>
        {pending ? "Ukladám…" : label}
        {hint && <span className="sr-only"> {hint}</span>}
      </Button>
      {state.status === "error" && <FieldError>{state.message}</FieldError>}
    </form>
  );
}
