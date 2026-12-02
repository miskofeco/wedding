"use client";

import { Suspense, use, useRef, useState } from "react";
import Link, { useLinkStatus } from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { cn } from "cn";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { SidebarGroup, SidebarGroupContent, SidebarMenu, SidebarMenuBadge, SidebarMenuButton, SidebarMenuItem } from "@/components/ui/sidebar";
import { Icon, type IconName } from "./Icon";
import { useReducedMotion } from "./motion";

// „Web“ opens its first part directly: /admin/obsah only redirects there, a round trip for nothing.
// `menu`: on desktop it lives in the account menu at the sidebar's foot (AccountMenu), not in this list.
const items: { href: string; match?: string; label: string; short: string; icon: IconName; menu?: boolean }[] = [
  { href: "/admin", label: "Prehľad", short: "Prehľad", icon: "overview" },
  { href: "/admin/odpovede", label: "Odpovede", short: "Odpovede", icon: "answers" },
  { href: "/admin/pozvani", label: "Pozvaní", short: "Pozvaní", icon: "invites" },
  { href: "/admin/zoznam", label: "Hostia", short: "Hostia", icon: "people" },
  { href: "/admin/ubytovanie", label: "Ubytovanie", short: "Ubytovanie", icon: "bed" },
  { href: "/admin/obsah/program", match: "/admin/obsah", label: "Obsah webu", short: "Web", icon: "content" },
  { href: "/admin/aktivita", label: "Aktivita", short: "Aktivita", icon: "clock", menu: true },
];

function useCurrent() {
  const path = usePathname();
  return (it: (typeof items)[number]) => (it.href === "/admin" ? path === "/admin" : path.startsWith(it.match ?? it.href));
}

/** A count next to a nav item, with the unit screen readers say after it („17 odpovedí“). */
export type NavBadges = Record<string, { n: number; unit: string }>;

/** The counts arrive after the shell has painted (they need the whole guest list). */
export type NavBadgesPromise = Promise<NavBadges>;

/** Section links in the desktop sidebar. */
export function AdminNav({ badges }: { badges: NavBadgesPromise }) {
  const current = useCurrent();
  return (
    <SidebarGroup>
      <SidebarGroupContent>
        <nav aria-label="Sekcie">
          <SidebarMenu className="gap-0.5">
            {items.filter((it) => !it.menu).map((it) => (
              <SidebarMenuItem key={it.href}>
                <SidebarMenuButton
                  asChild
                  isActive={current(it)}
                  className="h-10 gap-3 rounded-xl px-3 text-[0.8125rem] transition-[background-color,color,box-shadow] duration-150 [&>svg]:size-[1.125rem] data-active:bg-sidebar-accent data-active:font-semibold data-active:text-sidebar-accent-foreground data-active:shadow-[inset_0_1px_0_rgb(255_255_255/0.06),0_1px_2px_rgb(0_0_0/0.3)] data-active:[&>svg]:text-sidebar-ring"
                >
                  <Link href={it.href} aria-current={current(it) ? "page" : undefined}>
                    <Icon name={it.icon} />
                    <span>{it.label}</span>
                  </Link>
                </SidebarMenuButton>
                <Suspense fallback={null}>
                  <SidebarCount badges={badges} href={it.href} />
                </Suspense>
              </SidebarMenuItem>
            ))}
          </SidebarMenu>
        </nav>
      </SidebarGroupContent>
    </SidebarGroup>
  );
}

function SidebarCount({ badges, href }: { badges: NavBadgesPromise; href: string }) {
  const b = use(badges)[href];
  if (!b?.n) return null;
  return (
    <SidebarMenuBadge className="adm-fade peer-data-[size=default]/menu-button:top-2.5 bg-sidebar-accent text-sidebar-accent-foreground tabular-nums peer-data-active/menu-button:bg-sidebar-ring peer-data-active/menu-button:text-primary">
      {b.n}
      <span className="sr-only"> {b.unit}</span>
    </SidebarMenuBadge>
  );
}

/**
 * Tabs shown directly in the phone tab bar; the rest sit behind „Viac“. Four plus
 * „Viac“ is the most a phone bar holds with readable labels (HIG: five or fewer).
 */
const TABS = 4;

const tabCls =
  "group/tab relative flex min-h-13 w-full flex-col items-center justify-center gap-0.5 rounded-xl px-0.5 text-xs leading-tight font-medium text-sidebar-foreground transition-colors duration-150 hover:text-sidebar-accent-foreground focus-visible:outline-sidebar-ring aria-[current=page]:font-semibold aria-[current=page]:text-sidebar-accent-foreground data-current:font-semibold data-current:text-sidebar-accent-foreground short:min-h-10 short:flex-row short:gap-1.5";

/** The pill behind a tab's icon: butter on the open section, a soft breath while its page loads. */
function TabPill({ name }: { name: IconName }) {
  const { pending } = useLinkStatus();
  return (
    <span
      className={cn(
        "adm-press adm-tab-pill grid h-9 w-16 place-items-center rounded-full transition-[background-color,color,transform] duration-200 group-hover/tab:bg-sidebar-accent short:h-8 short:w-10",
        "group-aria-[current=page]/tab:bg-sidebar-ring group-aria-[current=page]/tab:text-primary group-data-current/tab:bg-sidebar-ring group-data-current/tab:text-primary",
        pending && "adm-tab-pending bg-sidebar-accent",
      )}
    >
      <Icon name={name} size={22} />
    </span>
  );
}

function TabCount({ badges, href }: { badges: NavBadgesPromise; href: string }) {
  const b = use(badges)[href];
  if (!b?.n) return null;
  return (
    // Keyed by the number, so a new answer pops the badge once.
    <span
      key={b.n}
      className="adm-pop absolute top-0 left-[calc(50%+0.625rem)] short:top-0.5 short:left-auto short:right-0 min-w-5 rounded-full bg-sidebar-primary px-1 text-center text-[0.6875rem] leading-5 font-semibold text-primary tabular-nums ring-2 ring-sidebar"
    >
      {b.n}
      <span className="sr-only"> {b.unit}</span>
    </span>
  );
}

/**
 * The main sections as a bottom tab bar on phones and tablets. Tapping the open tab
 * again scrolls to the top and fetches fresh data, as native tab bars do. „Viac“
 * opens a bottom sheet with the other sections and the account.
 */
export function AdminTabBar({ badges, account }: { badges: NavBadgesPromise; account: React.ReactNode }) {
  const current = useCurrent();
  const router = useRouter();
  const reduced = useReducedMotion();
  const [moreOpen, setMoreOpen] = useState(false);
  const moreTitle = useRef<HTMLHeadingElement>(null);
  const more = items.slice(TABS);
  const inMore = more.find((it) => current(it));

  const again = (e: React.MouseEvent) => {
    e.preventDefault();
    window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
    router.refresh();
  };

  return (
    <nav
      aria-label="Sekcie"
      className="adm-tabbar fixed inset-x-0 bottom-0 z-30 border-t border-sidebar-border bg-sidebar pt-1.5 pr-[max(0.375rem,var(--adm-safe-right))] pb-[max(0.5rem,calc(var(--adm-safe-bottom)+0.375rem))] short:pt-1 short:pb-[max(0.25rem,var(--adm-safe-bottom))] pl-[max(0.375rem,var(--adm-safe-left))] lg:hidden"
    >
      <ul className="mx-auto grid max-w-xl auto-cols-fr grid-flow-col gap-1">
        {items.slice(0, TABS).map((it) => {
          const on = current(it);
          return (
            <li key={it.href}>
              <Link href={it.href} aria-current={on ? "page" : undefined} className={tabCls} onClick={on ? again : undefined}>
                <TabPill name={it.icon} />
                {it.short}
                <Suspense fallback={null}>
                  <TabCount badges={badges} href={it.href} />
                </Suspense>
              </Link>
            </li>
          );
        })}
        <li>
          <Dialog open={moreOpen} onOpenChange={setMoreOpen}>
            <DialogTrigger className={tabCls} data-current={inMore ? "" : undefined}>
              {/* On one of its pages the tab names that page, so the bar still says where you are. */}
              <span
                className={cn(
                  "adm-press adm-tab-pill grid h-9 w-16 place-items-center rounded-full transition-[background-color,color,transform] duration-200 group-hover/tab:bg-sidebar-accent short:h-8 short:w-10",
                  inMore && "bg-sidebar-ring text-primary group-hover/tab:bg-sidebar-ring",
                )}
              >
                <Icon name={inMore?.icon ?? "menu"} size={22} />
              </span>
              {inMore?.short ?? "Viac"}
              {inMore && <span className="sr-only">, ďalšie sekcie</span>}
            </DialogTrigger>
            <DialogContent
              className="md:max-w-md"
              // Focus the title, not the first row: no ring nobody asked for on a tap.
              onOpenAutoFocus={(e) => {
                e.preventDefault();
                moreTitle.current?.focus({ preventScroll: true });
              }}
            >
              <div className="flex flex-col gap-1 px-5 pt-6 pb-[max(1.25rem,var(--adm-safe-bottom))] md:px-6 md:pt-6 md:pb-6">
                <DialogTitle ref={moreTitle} tabIndex={-1} className="font-heading text-xl font-semibold tracking-tight focus:outline-none">
                  Viac
                </DialogTitle>
                <DialogDescription className="sr-only">Ďalšie sekcie a účet</DialogDescription>
                <ul className="adm-rise mt-3 flex flex-col overflow-hidden rounded-xl bg-background">
                  {more.map((it) => {
                    const on = current(it);
                    return (
                      <li key={it.href} className="border-b border-border/70 last:border-0">
                        <Link
                          href={it.href}
                          aria-current={on ? "page" : undefined}
                          onClick={() => setMoreOpen(false)}
                          className="adm-press-row flex min-h-13 items-center gap-3 px-4 text-[0.9375rem] font-medium active:bg-muted aria-[current=page]:font-semibold"
                        >
                          <span aria-hidden="true" className={cn("grid size-8 place-items-center rounded-lg bg-card text-muted-foreground", on && "bg-sidebar-ring text-primary")}>
                            <Icon name={it.icon} size={18} />
                          </span>
                          <span className="flex-1">{it.label}</span>
                          <Suspense fallback={null}>
                            <MoreCount badges={badges} href={it.href} />
                          </Suspense>
                          <Icon name={on ? "check" : "chevron"} size={18} className="text-muted-foreground" />
                        </Link>
                      </li>
                    );
                  })}
                </ul>
                {account}
              </div>
            </DialogContent>
          </Dialog>
        </li>
      </ul>
    </nav>
  );
}

function MoreCount({ badges, href }: { badges: NavBadgesPromise; href: string }) {
  const b = use(badges)[href];
  if (!b?.n) return null;
  return (
    <span className="rounded-full bg-muted px-2 text-xs leading-6 font-semibold tabular-nums">
      {b.n}
      <span className="sr-only"> {b.unit}</span>
    </span>
  );
}
