"use client";

import { useActionState, useState } from "react";
import { signOutEverywhere } from "@/app/admin/actions";
import { initialAdminState } from "@/lib/admin";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field";
import { Icon } from "./Icon";
import { InlineConfirm } from "./InlineConfirm";

/** „Odhlásiť všetky zariadenia“, asked once inline like a delete: every other device signs in again. */
export function SignOutEverywhere() {
  const [confirming, setConfirming] = useState(false);
  const [state, run, pending] = useActionState(async () => {
    const r = await signOutEverywhere();
    if (r.status === "saved") setConfirming(false);
    return r;
  }, initialAdminState);

  return (
    <div className="flex flex-wrap items-center gap-2">
      {confirming ? (
        <InlineConfirm
          action={run}
          label="Odhlásiť všetky zariadenia"
          question="Odhlásiť všetky ostatné zariadenia?"
          confirm="Áno, odhlásiť"
          busy="Odhlasujem…"
          pending={pending}
          onCancel={() => setConfirming(false)}
        />
      ) : (
        <Button type="button" variant="outline" onClick={() => setConfirming(true)}>
          <Icon name="logout" data-icon="inline-start" />
          Odhlásiť všetky zariadenia
        </Button>
      )}
      {state.status === "saved" && (
        <p role="status" className="text-xs text-muted-foreground">
          {state.message}
        </p>
      )}
      {state.status === "error" && <FieldError>{state.message}</FieldError>}
    </div>
  );
}
