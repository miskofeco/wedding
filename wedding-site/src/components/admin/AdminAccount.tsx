"use client";

import { useFormStatus } from "react-dom";
import { cn } from "cn";
import { Icon } from "./Icon";

const row =
  "adm-press-row flex min-h-13 w-full items-center gap-3 px-4 text-left text-[0.9375rem] font-medium active:bg-muted disabled:opacity-60";

/** The account part of the phone „Viac“ sheet: who is signed in, the guest site, signing out. */
export function AdminAccount({
  disc,
  name,
  signedIn,
  siteHref,
  logout,
}: {
  /** The signed-in person's disc (Who.tsx is server-only). */
  disc: React.ReactNode;
  name: string;
  signedIn: string;
  siteHref: string;
  logout: () => Promise<void>;
}) {
  return (
    <section aria-label="Účet" className="mt-5 flex flex-col gap-2">
      <div className="flex items-center gap-3 px-1">
        {disc}
        <p className="flex min-w-0 flex-col leading-tight">
          <span className="truncate text-[0.9375rem] font-semibold">{name}</span>
          <span className="text-xs text-muted-foreground">{signedIn}</span>
        </p>
      </div>
      <ul className="flex flex-col overflow-hidden rounded-xl bg-background">
        <li className="border-b border-border/70">
          <a href={siteHref} target="_blank" rel="noopener" className={row}>
            <span aria-hidden="true" className="grid size-8 place-items-center rounded-lg bg-card text-muted-foreground">
              <Icon name="globe" size={18} />
            </span>
            <span className="flex-1">
              Zobraziť web<span className="sr-only"> (otvorí sa v novom okne)</span>
            </span>
            <Icon name="external" size={18} className="text-muted-foreground" />
          </a>
        </li>
        <li>
          <form action={logout}>
            <LogoutButton />
          </form>
        </li>
      </ul>
    </section>
  );
}

function LogoutButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={cn(row, "text-destructive")}>
      <span aria-hidden="true" className="grid size-8 place-items-center rounded-lg bg-card">
        <Icon name={pending ? "loader" : "logout"} size={18} className={pending ? "adm-spin" : undefined} />
      </span>
      <span className="flex-1">{pending ? "Odhlasujem…" : "Odhlásiť sa"}</span>
    </button>
  );
}
