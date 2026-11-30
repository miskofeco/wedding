"use client";

import { useActionState } from "react";
import { assignInvite } from "@/app/admin/actions";
import { initialAdminState } from "@/lib/admin";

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
    <form action={action} className="adm-assign" onClick={(e) => e.stopPropagation()}>
      <input type="hidden" name="id" value={answerId} />
      <input type="hidden" name="invite" value={inviteId ?? ""} />
      <button type="submit" className={`adm-btn adm-btn--small${quiet ? " adm-btn--ghost" : ""}`} disabled={pending} aria-busy={pending || undefined}>
        {pending ? "Ukladám…" : label}
        {hint && <span className="sr-only"> {hint}</span>}
      </button>
      {state.status === "error" && (
        <span className="adm-field__error" role="alert">
          {state.message}
        </span>
      )}
    </form>
  );
}
