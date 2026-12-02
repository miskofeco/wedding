"use client";

import { useActionState } from "react";
import { saveLodging } from "@/app/admin/actions";
import { initialAdminState, type AdminFormState } from "@/lib/admin";
import { Button } from "@/components/ui/button";
import { plural } from "./format";
import { guard } from "./guard";
import { Icon } from "./Icon";
import { Notice } from "./PageHead";

/**
 * Decisions about people who were on the list but no longer come (their answer changed to
 * „nepríde“ or was deleted). They are left out of every count; this lets the couple drop them.
 */
export function StaleLodging({ rows }: { rows: { id: string; name: string; place: string }[] }) {
  const [state, action, pending] = useActionState(
    (prev: AdminFormState, form: FormData) => guard(() => saveLodging(prev, form)),
    initialAdminState,
  );
  return (
    <Notice tone="review">
      <form action={action} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <input type="hidden" name="op" value="remove" />
        {rows.map((r) => (
          <input key={r.id} type="hidden" name="t" value={r.id} />
        ))}
        <span>
          <strong>
            {rows.length} {plural(rows.length, ["človek", "ľudia", "ľudí"])} už {rows.length === 1 ? "nepríde" : "neprídu"}, ale {rows.length === 1 ? "mal" : "mali"} ubytovanie:
          </strong>{" "}
          {rows.map((r) => (r.place ? `${r.name} (${r.place})` : r.name)).join(", ")}. Do súčtov sa nerátajú.
          {state.status === "error" && <span className="mt-1 block text-destructive">{state.message}</span>}
        </span>
        <Button type="submit" variant="outline" size="sm" disabled={pending} className="adm-press bg-card max-md:min-h-11">
          {pending && <Icon name="loader" className="adm-spin" data-icon="inline-start" />}
          Odstrániť zo zoznamu
        </Button>
      </form>
    </Notice>
  );
}
