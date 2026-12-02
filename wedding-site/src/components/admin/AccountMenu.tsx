"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useFormStatus } from "react-dom";
import { cn } from "cn";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Icon, type IconName } from "./Icon";

/** A menu row's glyph on a soft tile, the way the phone „Viac“ sheet draws its rows. */
function Tile({ name }: { name: IconName }) {
  return (
    <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground group-focus/dropdown-menu-item:bg-card">
      <Icon name={name} size={18} />
    </span>
  );
}

const item = "min-h-11 gap-3 rounded-[0.625rem] px-1.5 text-[0.8125rem] font-medium";

/**
 * Desktop sidebar: the signed-in person as a button that opens the account menu (activity,
 * the guest site, signing out), so the sidebar's foot holds only who is signed in and the
 * Sheet. `disc` is the person's WhoDisc (Who.tsx is server-only).
 */
export function AccountMenu({
  disc,
  name,
  signedIn,
  siteHref,
  logout,
}: {
  disc: React.ReactNode;
  name: string;
  signedIn: string;
  siteHref: string;
  logout: () => Promise<void>;
}) {
  const path = usePathname();
  const onActivity = path.startsWith("/admin/aktivita");
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn(
          "group/account flex w-full items-center gap-3 rounded-lg p-1 text-left outline-none transition-colors duration-150 hover:bg-sidebar-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sidebar-ring data-[state=open]:bg-sidebar-accent",
        )}
      >
        {disc}
        <span className="flex min-w-0 flex-1 flex-col leading-tight">
          <span className="truncate text-sm font-semibold text-sidebar-accent-foreground">{name}</span>
          <span className="text-xs">{onActivity ? "Aktivita" : signedIn}</span>
        </span>
        <Icon name="unfold" size={16} className="mr-1 shrink-0 text-sidebar-foreground transition-colors group-hover/account:text-sidebar-accent-foreground" />
        <span className="sr-only">: účet a ďalšie možnosti</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent side="right" align="end" sideOffset={26} className="w-64 rounded-2xl p-1.5">
        <DropdownMenuLabel className="flex items-center gap-3 px-1.5 pt-1.5 pb-2.5 text-foreground">
          {disc}
          <span className="flex min-w-0 flex-col leading-tight">
            <span className="truncate text-sm font-semibold">{name}</span>
            <span className="text-xs font-normal text-muted-foreground">{signedIn}</span>
          </span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator className="mx-0 mb-1.5" />
        <DropdownMenuGroup>
          <DropdownMenuItem asChild className={cn(item, onActivity && "bg-muted")}>
            <Link href="/admin/aktivita" aria-current={onActivity ? "page" : undefined}>
              <Tile name="clock" />
              <span className="flex flex-1 flex-col leading-tight">
                Aktivita
                <span className="text-xs font-normal text-muted-foreground">Kto čo kedy zmenil</span>
              </span>
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild className={item}>
            <a href={siteHref} target="_blank" rel="noopener">
              <Tile name="globe" />
              <span className="flex flex-1 flex-col leading-tight">
                Zobraziť web
                <span className="text-xs font-normal text-muted-foreground">Pozvánka očami hostí</span>
              </span>
              <Icon name="external" size={16} className="text-muted-foreground" />
              <span className="sr-only"> (otvorí sa v novom okne)</span>
            </a>
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator className="mx-0 my-1.5" />
        <form action={logout}>
          <LogoutItem />
        </form>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function LogoutItem() {
  const { pending } = useFormStatus();
  return (
    // A real submit button, so the menu closing on select doesn't cancel the sign-out.
    <DropdownMenuItem asChild variant="destructive" disabled={pending} className={cn(item, "w-full")}>
      <button type="submit">
        <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-lg bg-destructive/10">
          <Icon name={pending ? "loader" : "logout"} size={18} className={pending ? "adm-spin" : undefined} />
        </span>
        {pending ? "Odhlasujem…" : "Odhlásiť sa"}
      </button>
    </DropdownMenuItem>
  );
}
