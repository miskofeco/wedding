import type { Metadata } from "next";
import Link from "next/link";
import { site } from "@/content";
import { ADMIN_NAMES, requireAdmin } from "@/lib/auth";
import { daysUntil } from "@/lib/records";
import { Suspense } from "react";
import { AdminAccount } from "@/components/admin/AdminAccount";
import { AdminChrome } from "@/components/admin/AdminChrome";
import { Toaster } from "@/components/admin/Toast";
import { AdminNav, AdminTabBar, type NavBadges } from "@/components/admin/AdminNav";
import { plural } from "@/components/admin/format";
import { Icon } from "@/components/admin/Icon";
import { SyncButton } from "@/components/admin/SyncButton";
import { WhoDisc } from "@/components/admin/Who";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
} from "@/components/ui/sidebar";
import { logout } from "../actions";
import { loadBoard } from "../data";

export const metadata: Metadata = { title: { template: `%s · ${site.couple.mark}`, default: `Prehľad · ${site.couple.mark}` } };

/** The Google Sheet state: it needs the whole guest list, so it streams in after the shell. */
async function Sheet({ compact }: { compact?: boolean }) {
  const { sheet } = await loadBoard();
  return (
    <div className={compact ? "adm-fade flex" : "adm-fade"}>
      <SyncButton configured={sheet.configured} pending={sheet.pending} url={sheet.url} compact={compact} />
    </div>
  );
}

/**
 * The signed-in shell: an ink sidebar on desktop; on phones a sticky top bar and a tab bar.
 * Only the sign-in check is awaited here. The counts and the Sheet state stream in, so a
 * cold launch from the home screen paints the shell (and the page's skeleton, loading.tsx)
 * at once instead of a blank screen while the guest list loads.
 */
export default async function AdminAppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireAdmin();
  const signedIn = user === "baska" ? "Prihlásená" : "Prihlásený";
  const days = daysUntil(site.date);
  const when = days > 1 ? `o ${days} dní` : days === 1 ? "zajtra" : days === 0 ? "dnes" : "po svadbe";
  const badges = loadBoard().then(({ summary: { answers, waitingHouseholds } }): NavBadges => ({
    "/admin/odpovede": { n: answers, unit: plural(answers, ["odpoveď", "odpovede", "odpovedí"]) },
    "/admin/pozvani": { n: waitingHouseholds, unit: `${plural(waitingHouseholds, ["domácnosť", "domácnosti", "domácností"])} bez odpovede` },
  }));

  return (
    <SidebarProvider className="adm">
      <Sidebar collapsible="none" className="adm-side sticky top-0 hidden h-svh border-r border-sidebar-border lg:flex">
        <SidebarHeader className="gap-1.5 px-5 pt-7 pb-5">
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
        <SidebarContent className="px-1">
          <AdminNav badges={badges} />
        </SidebarContent>
        <SidebarFooter className="gap-1 px-3 pb-4">
          {/* Who is signed in and the Sheet's state, on one raised card above the two exits. */}
          <div className="mb-1 flex flex-col gap-1 rounded-xl bg-sidebar-accent/60 p-2 shadow-[inset_0_0_0_1px_var(--sidebar-border)]">
            <div className="flex items-center gap-3 px-1 py-1">
              <WhoDisc actor={user} className="ring-2 ring-sidebar-border" />
              <p className="flex min-w-0 flex-col leading-tight">
                <span className="truncate text-sm font-semibold text-sidebar-accent-foreground">{ADMIN_NAMES[user]}</span>
                <span className="text-xs">{signedIn}</span>
              </p>
            </div>
            <Suspense fallback={null}>
              <Sheet />
            </Suspense>
          </div>
          <SidebarMenu className="gap-0.5">
            <SidebarMenuItem>
              <SidebarMenuButton asChild>
                <a href={"/"} target="_blank" rel="noopener">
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
        <header className="adm-mobilebar adm-side sticky top-0 z-30 bg-sidebar short:static pt-(--adm-safe-top) text-sidebar-foreground lg:hidden">
          <div className="flex h-(--adm-topbar-h) items-center justify-between gap-2 pr-[max(0.5rem,var(--adm-safe-right))] pl-[max(1rem,var(--adm-safe-left))]">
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
              <Suspense fallback={null}>
                <Sheet compact />
              </Suspense>
              <span className="grid size-11 place-items-center" title={`${signedIn}: ${ADMIN_NAMES[user]}`}>
                <WhoDisc actor={user} className="size-8" />
                <span className="sr-only">
                  {signedIn}: {ADMIN_NAMES[user]}
                </span>
              </span>
            </div>
          </div>
        </header>
        <div className="flex min-w-0 flex-1 flex-col" id="obsah">
          {children}
        </div>
      </div>
      <AdminTabBar
        badges={badges}
        account={
          <AdminAccount
            disc={<WhoDisc actor={user} className="size-10 text-sm" />}
            name={ADMIN_NAMES[user]}
            signedIn={signedIn}
            siteHref={"/"}
            logout={logout}
          />
        }
      />
      <AdminChrome />
      <Toaster />
    </SidebarProvider>
  );
}
