"use client";

import { useActionState } from "react";
import { moveInvite } from "@/app/admin/actions";
import { initialInviteState } from "@/lib/admin";
import type { Invite } from "@/lib/records";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field";
import { plural } from "./format";
import { Icon } from "./Icon";

/** The potential tag: peony, dashed, with the count. `compact`: only the icon and „+N“ (the full words stay for screen readers). */
export function PotentialBadge({ n, whole = false, compact = false }: { n: number; whole?: boolean; compact?: boolean }) {
  const words = whole ? "Potenciálna" : `+${n} ${plural(n, ["potenciálny", "potenciálni", "potenciálnych"])}`;
  return (
    <Badge
      variant="potential"
      title={whole ? "Potenciálna pozvánka: nezaráta sa do počtov" : `${words}: nezarátajú sa do počtov`}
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

/** Moves an invitation between the active and the potential ones; the page refreshes with the new counts. */
export function MoveInvite({ invite, size = "default", variant = "outline" }: { invite: Invite; size?: "default" | "sm"; variant?: "default" | "outline" }) {
  const [state, action, pending] = useActionState(moveInvite, initialInviteState);
  return (
    <form action={action} className="inline-flex flex-wrap items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
      <input type="hidden" name="id" value={invite.id} />
      <input type="hidden" name="updatedAt" value={invite.updatedAt} />
      <input type="hidden" name="potential" value={invite.potential ? "0" : "1"} />
      <Button type="submit" size={size} variant={variant} disabled={pending} aria-busy={pending || undefined}>
        <Icon name={invite.potential ? "mailAdd" : "userQuestion"} data-icon="inline-start" />
        {pending ? "Presúvam…" : invite.potential ? "Presunúť medzi aktívne" : "Presunúť medzi potenciálne"}
        <span className="sr-only"> {invite.household}</span>
      </Button>
      {state.status === "error" && <FieldError>{state.message}</FieldError>}
    </form>
  );
}
