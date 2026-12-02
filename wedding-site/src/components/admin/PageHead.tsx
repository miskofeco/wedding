import Link from "next/link";
import { cn } from "cn";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Icon, type IconName } from "./Icon";

/** Page title row: title, one line of context, and the page's actions on the right. */
export function PageHead({ title, sub, children }: { title: string; sub?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-5 gap-y-3">
      <div className="flex min-w-0 flex-col gap-1">
        <h1 className="font-heading text-[1.75rem] leading-tight font-semibold tracking-tight text-balance md:text-4xl">{title}</h1>
        {sub && <p className="text-[0.8125rem]/relaxed text-muted-foreground">{sub}</p>}
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </header>
  );
}

/** A problem or a reminder at the top of a page. `tone` picks the colour. */
export function Notice({ tone = "warn", className, children }: { tone?: "warn" | "info" | "review"; className?: string; children: React.ReactNode }) {
  return (
    <Alert variant={tone} role={tone === "warn" ? "alert" : "status"} className={className}>
      <AlertDescription className="[&_strong]:font-semibold">{children}</AlertDescription>
    </Alert>
  );
}

/**
 * The page column: the same width and rhythm on every page, clear of the landscape
 * notch at the sides and of the tab bar (plus the home indicator) at the bottom.
 * Shared with the loading skeletons, so a skeleton and its page line up exactly.
 */
export const pageColumn = (narrow?: boolean) =>
  cn(
    "mx-auto flex w-full flex-col gap-4 pt-6 pr-[max(1rem,var(--adm-safe-right))] pb-[calc(var(--adm-tabbar-h)+var(--adm-safe-bottom)+2.5rem)] pl-[max(1rem,var(--adm-safe-left))] md:gap-5 md:pt-10 md:pr-[max(2rem,var(--adm-safe-right))] md:pl-[max(2rem,var(--adm-safe-left))] lg:pb-16",
    narrow ? "max-w-5xl" : "max-w-7xl",
  );

/** The page body: one column of cards, the same width and rhythm on every page. */
export function Page({ narrow, className, children }: { narrow?: boolean; className?: string; children: React.ReactNode }) {
  return (
    <main className={cn("adm-page", pageColumn(narrow), className)}>
      {children}
    </main>
  );
}

/** A titled card; `id` labels the region for screen readers. */
export function Panel({
  id,
  anchor,
  icon,
  title,
  description,
  action,
  className,
  children,
}: {
  id: string;
  /** An in-page link target, e.g. „kuchyna“ for /admin/zoznam#kuchyna. */
  anchor?: string;
  /** A small glyph before the title, to tell the cards apart at a glance. */
  icon?: IconName;
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <Card id={anchor} role="region" aria-labelledby={id} className={className}>
      <CardHeader>
        <CardTitle>
          <h2 id={id} className="flex items-center gap-2.5">
            {icon && <IconTile name={icon} />}
            {title}
          </h2>
        </CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
        {action && <CardAction>{action}</CardAction>}
      </CardHeader>
      {children}
    </Card>
  );
}

/** A glyph on a soft tile: card titles and headline numbers. */
export function IconTile({ name, className }: { name: IconName; className?: string }) {
  return (
    <span aria-hidden="true" className={cn("grid size-7 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground", className)}>
      <Icon name={name} size={16} />
    </span>
  );
}

/** „Všetky ›“ in a card's corner. */
export function PanelLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Button variant="ghost" size="sm" asChild className="text-muted-foreground">
      <Link href={href}>
        {children}
        <Icon name="chevron" data-icon="inline-end" />
      </Link>
    </Button>
  );
}

/** A quiet line of text where a list or chart has nothing to show yet. */
export function EmptyLine({ className, children }: { className?: string; children: React.ReactNode }) {
  return <p className={cn("text-xs/relaxed text-muted-foreground", className)}>{children}</p>;
}
