"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "cn";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { SidebarGroup, SidebarGroupContent, SidebarMenu, SidebarMenuBadge, SidebarMenuButton, SidebarMenuItem } from "@/components/ui/sidebar";
import { Icon, type IconName } from "./Icon";

const items: { href: string; label: string; short: string; icon: IconName }[] = [
  { href: "/admin", label: "Prehľad", short: "Prehľad", icon: "overview" },
  { href: "/admin/odpovede", label: "Odpovede", short: "Odpovede", icon: "answers" },
  { href: "/admin/pozvani", label: "Pozvaní", short: "Pozvaní", icon: "invites" },
  { href: "/admin/zoznam", label: "Hostia", short: "Hostia", icon: "people" },
  { href: "/admin/ubytovanie", label: "Ubytovanie", short: "Ubytovanie", icon: "bed" },
  { href: "/admin/obsah", label: "Obsah webu", short: "Web", icon: "content" },
  { href: "/admin/aktivita", label: "Aktivita", short: "Aktivita", icon: "clock" },
];

function useCurrent() {
  const path = usePathname();
  return (href: string) => (href === "/admin" ? path === "/admin" : path.startsWith(href));
}

/** A count next to a nav item, with the unit screen readers say after it („17 odpovedí“). */
export type NavBadges = Record<string, { n: number; unit: string }>;

/** Section links in the desktop sidebar. */
export function AdminNav({ badges }: { badges: NavBadges }) {
  const current = useCurrent();
  return (
    <SidebarGroup>
      <SidebarGroupContent>
        <nav aria-label="Sekcie">
          <SidebarMenu>
            {items.map((it) => (
              <SidebarMenuItem key={it.href}>
                <SidebarMenuButton
                  asChild
                  isActive={current(it.href)}
                  className="h-10 gap-2.5 px-3 text-[0.8125rem] transition-colors duration-150 data-active:bg-sidebar-accent data-active:font-semibold data-active:text-sidebar-accent-foreground data-active:[&>svg]:text-sidebar-ring"
                >
                  <Link href={it.href} aria-current={current(it.href) ? "page" : undefined}>
                    <Icon name={it.icon} />
                    <span>{it.label}</span>
                  </Link>
                </SidebarMenuButton>
                {badges[it.href]?.n ? (
                  <SidebarMenuBadge className="rounded-full peer-data-[size=default]/menu-button:top-2.5 bg-sidebar-accent px-1.5 text-sidebar-accent-foreground tabular-nums peer-data-active/menu-button:bg-sidebar-ring peer-data-active/menu-button:text-primary">
                    {badges[it.href].n}
                    <span className="sr-only"> {badges[it.href].unit}</span>
                  </SidebarMenuBadge>
                ) : null}
              </SidebarMenuItem>
            ))}
          </SidebarMenu>
        </nav>
      </SidebarGroupContent>
    </SidebarGroup>
  );
}

/** Tabs shown directly in the phone tab bar; the rest sit behind „Viac“. */
const TABS = 3;

const tabCls = (on: boolean) =>
  cn(
    "group/tab relative flex min-h-13 w-full flex-col items-center justify-center gap-1 rounded-md px-0.5 text-[0.6875rem] font-medium text-sidebar-foreground transition-colors duration-150 hover:text-sidebar-accent-foreground focus-visible:outline-sidebar-ring",
    on && "font-semibold text-sidebar-accent-foreground",
  );

function TabIcon({ name, on }: { name: IconName; on: boolean }) {
  return (
    <span
      className={cn(
        "adm-press grid h-7 w-12 place-items-center rounded-full transition-[background-color,color,transform] duration-200 group-hover/tab:bg-sidebar-accent",
        on && "bg-sidebar-ring text-primary group-hover/tab:bg-sidebar-ring",
      )}
    >
      <Icon name={name} />
    </span>
  );
}

/** The main sections as a bottom tab bar on phones and tablets; the others open from „Viac“. */
export function AdminTabBar({ badges }: { badges: NavBadges }) {
  const current = useCurrent();
  const more = items.slice(TABS);
  const inMore = more.find((it) => current(it.href));
  return (
    <nav
      aria-label="Sekcie"
      className="adm-tabbar fixed inset-x-0 bottom-0 z-30 border-t border-sidebar-border bg-sidebar px-1.5 pt-1.5 pb-[calc(0.375rem+env(safe-area-inset-bottom))] lg:hidden"
    >
      <ul className="grid auto-cols-fr grid-flow-col gap-1">
        {items.slice(0, TABS).map((it) => {
          const on = current(it.href);
          return (
            <li key={it.href}>
              <Link href={it.href} aria-current={on ? "page" : undefined} className={tabCls(on)}>
                <TabIcon name={it.icon} on={on} />
                {it.short}
                {badges[it.href]?.n ? (
                  <span className="absolute top-0.5 left-[calc(50%+0.625rem)] min-w-4.5 rounded-full bg-sidebar-primary px-1 text-center text-[0.625rem] leading-4 font-semibold text-primary ring-2 ring-sidebar">
                    {badges[it.href].n}
                    <span className="sr-only"> {badges[it.href].unit}</span>
                  </span>
                ) : null}
              </Link>
            </li>
          );
        })}
        <li>
          <DropdownMenu>
            <DropdownMenuTrigger className={tabCls(!!inMore)}>
              {/* On one of its pages the tab names that page, so the bar still says where you are. */}
              <TabIcon name={inMore?.icon ?? "menu"} on={!!inMore} />
              {inMore?.short ?? "Viac"}
              {inMore && <span className="sr-only">, ďalšie sekcie</span>}
            </DropdownMenuTrigger>
            <DropdownMenuContent side="top" align="end" sideOffset={8} className="w-52">
              {more.map((it) => {
                const on = current(it.href);
                return (
                  <DropdownMenuItem key={it.href} asChild className={cn("min-h-11 gap-2.5 text-[0.8125rem]", on && "font-semibold")}>
                    <Link href={it.href} aria-current={on ? "page" : undefined}>
                      <Icon name={it.icon} className="size-5!" />
                      {it.label}
                      {on && <Icon name="check" className="ml-auto" />}
                    </Link>
                  </DropdownMenuItem>
                );
              })}
            </DropdownMenuContent>
          </DropdownMenu>
        </li>
      </ul>
    </nav>
  );
}
