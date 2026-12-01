"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { SidebarGroup, SidebarGroupContent, SidebarMenu, SidebarMenuBadge, SidebarMenuButton, SidebarMenuItem } from "@/components/ui/sidebar";
import { Icon, type IconName } from "./Icon";

const items: { href: string; label: string; short: string; icon: IconName }[] = [
  { href: "/admin", label: "Prehľad", short: "Prehľad", icon: "overview" },
  { href: "/admin/odpovede", label: "Odpovede", short: "Odpovede", icon: "answers" },
  { href: "/admin/pozvani", label: "Pozvaní", short: "Pozvaní", icon: "invites" },
  { href: "/admin/zoznam", label: "Hostia a kuchyňa", short: "Hostia", icon: "people" },
  { href: "/admin/obsah", label: "Obsah webu", short: "Web", icon: "content" },
];

function useCurrent() {
  const path = usePathname();
  return (href: string) => (href === "/admin" ? path === "/admin" : path.startsWith(href));
}

/** Section links in the desktop sidebar. */
export function AdminNav({ badges }: { badges: Record<string, number> }) {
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
                  className="h-9 text-[0.8125rem] data-active:bg-sidebar-primary data-active:text-sidebar-primary-foreground"
                >
                  <Link href={it.href} aria-current={current(it.href) ? "page" : undefined}>
                    <Icon name={it.icon} />
                    <span>{it.label}</span>
                  </Link>
                </SidebarMenuButton>
                {badges[it.href] ? (
                  <SidebarMenuBadge className="rounded-full peer-data-[size=default]/menu-button:top-2 bg-sidebar-accent px-1.5 text-sidebar-accent-foreground peer-data-active/menu-button:bg-primary peer-data-active/menu-button:text-primary-foreground">
                    {badges[it.href]}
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

/** The same sections as a bottom tab bar on phones and tablets. */
export function AdminTabBar({ badges }: { badges: Record<string, number> }) {
  const current = useCurrent();
  return (
    <nav
      aria-label="Sekcie"
      className="adm-tabbar fixed inset-x-0 bottom-0 z-30 border-t border-sidebar-border bg-sidebar px-1.5 pt-1.5 pb-[calc(0.375rem+env(safe-area-inset-bottom))] lg:hidden"
    >
      <ul className="grid auto-cols-fr grid-flow-col gap-1">
        {items.map((it) => {
          const on = current(it.href);
          return (
            <li key={it.href}>
              <Link
                href={it.href}
                aria-current={on ? "page" : undefined}
                className={cn(
                  "relative flex min-h-13 flex-col items-center justify-center gap-0.5 rounded-md px-0.5 text-[0.6875rem] font-medium text-sidebar-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:outline-sidebar-ring",
                  on && "bg-sidebar-primary text-sidebar-primary-foreground hover:bg-sidebar-primary hover:text-sidebar-primary-foreground",
                )}
              >
                <Icon name={it.icon} />
                {it.short}
                {badges[it.href] ? (
                  <span className="absolute top-1 left-[calc(50%+0.375rem)] min-w-4.5 rounded-full bg-sidebar-ring px-1 text-center text-[0.625rem] leading-4 font-semibold text-primary">
                    {badges[it.href]}
                    <span className="sr-only"> nových</span>
                  </span>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
