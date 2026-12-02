import type { Metadata } from "next";
import Link from "next/link";
import { site } from "@/content";
import { ADMIN_NAMES, requireAdmin } from "@/lib/auth";
import { guestHref } from "@/lib/guest-url";
import { daysUntil } from "@/lib/records";
import { AdminNav, AdminTabBar, type NavBadges } from "@/components/admin/AdminNav";
import { plural } from "@/components/admin/format";
import { Icon } from "@/components/admin/Icon";
import { SyncButton } from "@/components/admin/SyncButton";
import { WhoDisc } from "@/components/admin/Who";
import { Button } from "@/components/ui/button";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarSeparator,
} from "@/components/ui/sidebar";
import { logout } from "../actions";
import { loadBoard } from "../data";

export const metadata: Metadata = { title: { template: `%s · ${site.couple.mark}`, default: `Prehľad · ${site.couple.mark}` } };

/** The signed-in shell: an ink sidebar on desktop; on phones a top bar and a tab bar. */
export default async function AdminAppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireAdmin();
  const signedIn = user === "baska" ? "Prihlásená" : "Prihlásený";
  const board = await loadBoard();
  const days = daysUntil(site.date);
  const when = days > 1 ? `o ${days} dní` : days === 1 ? "zajtra" : days === 0 ? "dnes" : "po svadbe";
  const { answers, waitingHouseholds } = board.summary;
  const badges: NavBadges = {
    "/admin/odpovede": { n: answers, unit: plural(answers, ["odpoveď", "odpovede", "odpovedí"]) },
    "/admin/pozvani": { n: waitingHouseholds, unit: `${plural(waitingHouseholds, ["domácnosť", "domácnosti", "domácností"])} bez odpovede` },
  };
  const sheet = { configured: board.sheet.configured, pending: board.sheet.pending, url: board.sheet.url };

  return (
    <SidebarProvider className="adm">
      <Sidebar collapsible="none" className="adm-side sticky top-0 hidden h-svh border-r border-sidebar-border lg:flex">
        <SidebarHeader className="gap-1 px-4 pt-6 pb-4">
          <Link
            className="font-heading text-2xl leading-none font-semibold tracking-tight whitespace-nowrap text-sidebar-accent-foreground"
            href="/admin"
          >
            {site.couple.mark}
          </Link>
          <p className="flex items-baseline gap-2 text-xs">
            {site.dateLabel}
            <span className="font-semibold text-sidebar-ring">{when}</span>
          </p>
        </SidebarHeader>
        <SidebarContent>
          <AdminNav badges={badges} />
        </SidebarContent>
        <SidebarSeparator className="mx-0" />
        <SidebarFooter className="pb-4">
          <div className="flex items-center gap-3 px-2 pb-1">
            <WhoDisc actor={user} className="ring-2 ring-sidebar-border" />
            <p className="flex min-w-0 flex-col leading-tight">
              <span className="truncate text-sm font-semibold text-sidebar-accent-foreground">{ADMIN_NAMES[user]}</span>
              <span className="text-xs">{signedIn}</span>
            </p>
          </div>
          <SyncButton {...sheet} />
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton asChild>
                <a href={guestHref("/")} target="_blank" rel="noopener">
                  <Icon name="globe" />
                  <span>
                    Zobraziť web<span className="sr-only"> (otvorí sa v novom okne)</span>
                  </span>
                </a>
              </SidebarMenuButton>
            </SidebarMenuItem>
            <SidebarMenuItem>
              <form action={logout}>
                <SidebarMenuButton type="submit">
                  <Icon name="logout" />
                  <span>Odhlásiť sa</span>
                </SidebarMenuButton>
              </form>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>
      </Sidebar>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="adm-mobilebar adm-side flex items-center justify-between gap-2 bg-sidebar py-2 pr-2 pl-4 text-sidebar-foreground lg:hidden">
          <p className="flex min-w-0 items-baseline gap-3">
            <Link
              className="font-heading text-xl leading-none font-semibold tracking-tight whitespace-nowrap text-sidebar-accent-foreground"
              href="/admin"
            >
              {site.couple.mark}
            </Link>
            <span className="truncate text-xs">
              {site.dateLabel} <span className="font-semibold text-sidebar-ring">{when}</span>
            </span>
          </p>
          <div className="flex items-center">
            <span className="mr-1 grid size-11 place-items-center" title={`${signedIn}: ${ADMIN_NAMES[user]}`}>
              <WhoDisc actor={user} className="size-8" />
              <span className="sr-only">
                {signedIn}: {ADMIN_NAMES[user]}
              </span>
            </span>
            <SyncButton {...sheet} compact />
            <Button
              asChild
              size="icon"
              variant="ghost"
              className="text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
            >
              <a href={guestHref("/")} target="_blank" rel="noopener" aria-label="Zobraziť web (otvorí sa v novom okne)">
                <Icon name="globe" />
              </a>
            </Button>
            <form action={logout}>
              <Button
                type="submit"
                size="icon"
                variant="ghost"
                className="text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                aria-label="Odhlásiť sa"
              >
                <Icon name="logout" />
              </Button>
            </form>
          </div>
        </header>
        <div className="flex min-w-0 flex-1 flex-col" id="obsah">
          {children}
        </div>
      </div>
      <AdminTabBar badges={badges} />
    </SidebarProvider>
  );
}
