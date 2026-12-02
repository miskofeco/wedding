"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "cn";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group";
import { Table } from "@/components/ui/table";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Icon } from "./Icon";
import { Initials, type InitialsTone } from "./Initials";
import { pillTrack, useSlidingPill } from "./Segmented";

/**
 * On a phone held upright the bar sticks under the top bar, on the page's own tone and
 * bleeding to the screen edges, so search and filters stay in reach down a long list.
 * Not in landscape or wider: there the screen is too short to give up the height.
 */
const stickyBar = cn(
  "phone:sticky phone:top-[calc(var(--adm-topbar-h)+var(--adm-safe-top))] phone:z-20 phone:-my-2 phone:bg-background/95 phone:py-2 phone:backdrop-blur-sm",
  "phone:-mr-[max(1rem,var(--adm-safe-right))] phone:-ml-[max(1rem,var(--adm-safe-left))] phone:pr-[max(1rem,var(--adm-safe-right))] phone:pl-[max(1rem,var(--adm-safe-left))]",
);

/** The row above a table: search, filters, then the page's buttons pushed right. `sticky`: see `stickyBar`. */
export function Toolbar({ sticky, children }: { sticky?: boolean; children: React.ReactNode }) {
  return <div className={cn("flex flex-wrap items-center gap-2", sticky && stickyBar)}>{children}</div>;
}
export function ToolbarEnd({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={cn("flex w-full flex-wrap gap-2 md:ml-auto md:w-auto max-md:*:last:flex-1", className)}>{children}</div>;
}

export function SearchBox({
  value,
  onChange,
  placeholder,
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  className?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <InputGroup className={cn("w-full bg-card md:w-56 2xl:w-72", className)}>
      <InputGroupAddon>
        <Icon name="search" />
      </InputGroupAddon>
      <InputGroupInput
        ref={input}
        type="search"
        enterKeyHint="search"
        aria-label="Hľadať"
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        // The list filters as you type; Enter only puts the keyboard away so the results show.
        onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && e.currentTarget.blur()}
        // Our own clear button below replaces the browser's, so there's one, the same everywhere.
        className="[&::-webkit-search-cancel-button]:appearance-none"
      />
      {value && (
        <InputGroupAddon align="inline-end">
          <InputGroupButton
            size="icon-xs"
            aria-label="Vymazať hľadanie"
            className="text-muted-foreground"
            onClick={() => {
              onChange("");
              input.current?.focus();
            }}
          >
            <Icon name="close" />
          </InputGroupButton>
        </InputGroupAddon>
      )}
    </InputGroup>
  );
}

/**
 * One-of filters with a count each. One row that swipes sideways on phones instead of wrapping,
 * snapping to a chip, with the active one scrolled into view on arrival (a deep link like
 * ?filter=bez can pick a chip far right). The „on“ pill slides between chips.
 */
export function FilterChips<F extends string>({
  label,
  value,
  onChange,
  options,
  className,
}: {
  label: string;
  value: F;
  onChange: (v: F) => void;
  options: { id: F; label: string; count: number; alert?: boolean }[];
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  // Which ends have chips scrolled out of view: those ends fade out, so a cut chip reads as
  // „more this way“ rather than as a broken one.
  const [more, setMore] = useState<"start" | "end" | "both" | undefined>();
  useSlidingPill(ref, "[data-state=on]", value);
  useEffect(() => {
    const row = ref.current;
    if (!row) return;
    const on = row.querySelector<HTMLElement>("[data-state=on]");
    // scrollLeft, not scrollIntoView, which would also scroll the page.
    if (on && row.scrollWidth > row.clientWidth) row.scrollLeft = on.offsetLeft - (row.clientWidth - on.offsetWidth) / 2;
    const measure = () => {
      const start = row.scrollLeft > 2;
      const end = row.scrollLeft + row.clientWidth < row.scrollWidth - 2;
      setMore(start && end ? "both" : start ? "start" : end ? "end" : undefined);
    };
    measure();
    row.addEventListener("scroll", measure, { passive: true });
    const ro = new ResizeObserver(measure);
    ro.observe(row);
    return () => (row.removeEventListener("scroll", measure), ro.disconnect());
  }, []);
  return (
    <ToggleGroup
      ref={ref}
      type="single"
      spacing={0.5}
      aria-label={label}
      data-more={more}
      value={value}
      // A single toggle group lets the active item be switched off; a filter always has one on.
      onValueChange={(v) => v && onChange(v as F)}
      className={cn(
        "group/chips max-w-full snap-x [--fade:2.5rem] data-[more=both]:mask-[linear-gradient(to_right,transparent,#000_var(--fade),#000_calc(100%-var(--fade)),transparent)] data-[more=end]:mask-[linear-gradient(to_right,#000_calc(100%-var(--fade)),transparent)] data-[more=start]:mask-[linear-gradient(to_right,transparent,#000_var(--fade))] snap-proximity scroll-px-0.5 overflow-x-auto rounded-full bg-muted p-1 touch:p-0.5 phone:p-0.5 [scrollbar-width:none] max-md:w-full [&::-webkit-scrollbar]:hidden",
        pillTrack,
        className,
      )}
    >
      {options.map((o) => (
        <ToggleGroupItem
          key={o.id}
          value={o.id}
          // Same size and inset as Segmented: 28px pills in a 4px-padded track, so it lines up with 36px fields.
          // Phones: a little tighter, and growing to fill the row when every chip fits.
          className="relative h-7! shrink-0 snap-start gap-1.5 rounded-full! px-2.5! max-md:grow max-md:px-2! text-muted-foreground hover:bg-card/60 data-[state=on]:bg-card data-[state=on]:text-foreground data-[state=on]:shadow-xs group-data-pill/chips:data-[state=on]:bg-transparent group-data-pill/chips:data-[state=on]:shadow-none"
        >
          {o.label}
          {o.alert ? (
            <Badge variant="review" className="tabular-nums">
              {o.count}
            </Badge>
          ) : (
            <span className="text-muted-foreground tabular-nums">{o.count}</span>
          )}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

/** A table on a card. On phones each row turns into its own card (see admin.css, `data-label`). */
export function TableCard({ children, className, flush }: { children: React.ReactNode; className?: string; flush?: boolean }) {
  return (
    <Card className={cn("adm-table gap-0 py-0 max-md:bg-transparent max-md:ring-0", flush && "rounded-none bg-transparent ring-0", className)}>
      <Table className="[&_tbody_td]:align-middle [&_tbody_th]:align-middle [&_td]:px-3 [&_td]:py-2.5 [&_th]:px-3 [&_thead_th]:bg-muted/40">
        {children}
      </Table>
    </Card>
  );
}

/**
 * Phones only: a table's rows as a list of compact cards, built for the small screen instead of
 * folding table cells into a label grid. Pair it with `<TableCard className="max-md:hidden">`.
 */
export function RowCards({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  // The cards rise in once, on arrival. Dropped after the last one has risen, so rows a filter
  // or a search brings back later just appear instead of replaying the entrance on every keystroke.
  const [arriving, setArriving] = useState(true);
  return (
    <ul
      aria-label={label}
      className={cn("flex flex-col gap-2 md:hidden print:hidden", arriving && "adm-rise", className)}
      onAnimationEnd={(e) => arriving && e.target === e.currentTarget.lastElementChild && setArriving(false)}
    >
      {children}
    </ul>
  );
}

/**
 * One row as a card. A header (initials disc beside the name, the state pill on the name's line,
 * and an optional muted subtitle under it), then the body at the card's full width, so nothing
 * hangs in a column under the disc. The name is the button that opens the row; its hit area
 * stretches over the whole card, so put other controls in a `relative z-10` wrapper
 * (RowCardFooter does this for its end slot).
 */
export function RowCard({
  name,
  tone,
  onOpen,
  badge,
  subtitle,
  children,
  footer,
  className,
}: {
  name: string;
  tone?: InitialsTone;
  onOpen: () => void;
  badge?: React.ReactNode;
  subtitle?: React.ReactNode;
  children?: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
}) {
  return (
    <li
      className={cn(
        "adm-press-row relative flex flex-col rounded-xl bg-card ring-1 ring-foreground/8 has-[[data-row-open]:active]:bg-muted/50",
        className,
      )}
    >
      <div className="flex items-center gap-3 px-4 pt-3.5 pb-3 last:pb-3.5">
        <Initials name={name} tone={tone} className="size-10 text-xs" />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <div className="flex items-start justify-between gap-2">
            <button
              type="button"
              data-row-open=""
              onClick={onOpen}
              className="min-w-0 py-0.5 text-left text-[0.9375rem]/snug font-semibold text-pretty outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-2 focus-visible:after:ring-ring"
            >
              {name}
            </button>
            {badge && <span className="shrink-0">{badge}</span>}
          </div>
          {subtitle && <div className="line-clamp-2 text-[0.8125rem]/snug text-muted-foreground">{subtitle}</div>}
        </div>
      </div>
      {children && <div className="flex flex-col gap-2 px-4 pb-3.5">{children}</div>}
      {footer}
    </li>
  );
}

/** The card's last line: context on the left, one action on the right. */
export function RowCardFooter({ children, action }: { children?: React.ReactNode; action: React.ReactNode }) {
  return (
    <div className="flex min-h-12 items-center justify-between gap-3 border-t border-foreground/6 py-1 pr-2 pl-4">
      <span className="min-w-0 text-xs text-muted-foreground">{children}</span>
      <span className="relative z-10 shrink-0">{action}</span>
    </div>
  );
}

/** A line of short facts under the name, wrapping as needed. */
export function RowMeta({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted-foreground", className)}>{children}</div>;
}

/** What a table shows when it has no rows: a title when nothing exists yet, a way out when a filter hides everything. */
export function EmptyState({ title, children, action }: { title?: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <Empty className="py-10">
      <EmptyHeader>
        {title && <EmptyTitle>{title}</EmptyTitle>}
        <EmptyDescription>{children}</EmptyDescription>
      </EmptyHeader>
      {action && <EmptyContent>{action}</EmptyContent>}
    </Empty>
  );
}

/** Label / value pairs in the detail dialog. */
export function DetailList({ children }: { children: React.ReactNode }) {
  return <dl className="flex flex-col divide-y divide-border border-t first:border-t-0">{children}</dl>;
}
export function Detail({ label, children, className }: { label: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <div className="grid gap-1 py-3 sm:grid-cols-[9rem_minmax(0,1fr)] sm:gap-3">
      <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
      <dd className={cn("min-w-0 text-xs/relaxed phone:text-sm/relaxed", className)}>{children}</dd>
    </div>
  );
}

/** A dash for an empty cell. */
export const Dash = () => <span className="text-muted-foreground">–</span>;

/** A second, quieter line under a cell's value. */
export function Sub({ children, className }: { children: React.ReactNode; className?: string }) {
  return <span className={cn("mt-0.5 block text-[0.6875rem] font-normal text-muted-foreground phone:text-xs", className)}>{children}</span>;
}
