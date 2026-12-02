"use client";

import { useActionState } from "react";
import { cn } from "cn";
import { moveInvite } from "@/app/admin/actions";
import { initialInviteState, type InviteFormState } from "@/lib/admin";
import type { Invite } from "@/lib/records";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field";
import { plural } from "./format";
import { Icon } from "./Icon";
import { toast } from "./Toast";

/**
 * The potential tag: peony, dashed, with the count of „možno“ places on an active invitation.
 * `whole`: the invitation is not sent yet (a neutral tag, since its people are not guests at all).
 * `compact`: only the icon and „+N“ (the full words stay for screen readers).
 */
export function PotentialBadge({ n, whole = false, compact = false }: { n: number; whole?: boolean; compact?: boolean }) {
  if (whole)
    return (
      <Badge variant="outline" className="border-dashed" title="Zatiaľ nepozvaní: nerátajú sa do počtov">
        <Icon name="mailAdd" data-icon="inline-start" />
        Zatiaľ nepozvaní
      </Badge>
    );
  const words = `+${n} ${plural(n, ["potenciálny", "potenciálni", "potenciálnych"])}`;
  return (
    // The title is a hover extra; the invitation's detail says the same in words (InvitesTable).
    <Badge
      variant="potential"
      title={`${words}: nezarátajú sa do počtov`}
      className={compact ? "gap-0.5 px-1.5 tabular-nums" : undefined}
    >
      <Icon name="userQuestion" data-icon="inline-start" />
      {compact ? (
        <>
          <span aria-hidden="true">+{n}</span>
          <span className="sr-only">{plural(n, ["potenciálny", "potenciálni", "potenciálnych"])}</span>
        </>
      ) : (
        words
      )}
    </Badge>
  );
}

/** Moves an invitation between the active ones and the not yet invited; the page refreshes with the new counts. */
export function MoveInvite({
  invite,
  size = "default",
  variant = "outline",
  className,
}: {
  invite: Invite;
  size?: "default" | "sm";
  variant?: "default" | "outline";
  className?: string;
}) {
  const [state, action, pending] = useMoveInvite(invite);
  return (
    <form action={action} className={cn("inline-flex flex-wrap items-center gap-1.5", className)} onClick={(e) => e.stopPropagation()}>
      <input type="hidden" name="id" value={invite.id} />
      <input type="hidden" name="updatedAt" value={invite.updatedAt} />
      <input type="hidden" name="potential" value={invite.potential ? "0" : "1"} />
      <Button type="submit" size={size} variant={variant} disabled={pending} aria-busy={pending || undefined}>
        <Icon name={invite.potential ? "mailAdd" : "undo"} data-icon="inline-start" />
        {pending ? "Presúvam…" : invite.potential ? "Presunúť medzi aktívne" : "Presunúť medzi nepozvaných"}
        <span className="sr-only"> {invite.household}</span>
      </Button>
      {state.status === "error" && <FieldError>{state.message}</FieldError>}
    </form>
  );
}

/** The move's action state, also for a menu item that sends it without a form (`moveForm`). */
export function useMoveInvite(invite: Invite) {
  return useActionState(async (prev: InviteFormState, form: FormData) => {
    const r = await moveInvite(prev, form);
    // The row leaves this table for the other one, so say where it went.
    if (r.status === "saved") toast(form.get("potential") === "1" ? `${invite.household}: medzi nepozvanými` : `${invite.household}: medzi aktívnymi`);
    return r;
  }, initialInviteState);
}

/** The fields `MoveInvite` posts. */
export function moveForm(invite: Invite) {
  const form = new FormData();
  form.set("id", invite.id);
  form.set("updatedAt", invite.updatedAt);
  form.set("potential", invite.potential ? "0" : "1");
  return form;
}
