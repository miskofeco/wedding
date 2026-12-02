import { cn } from "cn";
import type { Actor } from "@/lib/activity";
import { ADMIN_NAMES, isAdminUser } from "@/lib/session";
import { Icon } from "./Icon";

/** How the log names someone. Guests stay anonymous. */
export function actorName(actor: Actor): string {
  if (isAdminUser(actor)) return ADMIN_NAMES[actor];
  return actor === "guest" ? "Hosť" : "Neznáme meno";
}

const DISC: Record<Actor, string> = {
  baska: "bg-who-baska text-foreground",
  misko: "bg-who-misko text-foreground",
  guest: "bg-neutral-soft text-muted-foreground",
  unknown: "bg-declined-soft text-foreground",
};

/** Someone's disc: initials for the two of us, a glyph for a guest or an unknown name. Decorative. */
export function WhoDisc({ actor, className }: { actor: Actor; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn("grid size-9 shrink-0 place-items-center rounded-full text-xs font-semibold tracking-wide", DISC[actor], className)}
    >
      {isAdminUser(actor) ? ADMIN_NAMES[actor][0] : <Icon name={actor === "guest" ? "adult" : "warning"} size={16} />}
    </span>
  );
}
