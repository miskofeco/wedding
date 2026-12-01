"use client";

import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Table } from "@/components/ui/table";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Icon } from "./Icon";

/** The row above a table: search, filters, then the page's buttons pushed right. */
export function Toolbar({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-wrap items-center gap-2">{children}</div>;
}
export function ToolbarEnd({ children }: { children: React.ReactNode }) {
  return <div className="flex w-full flex-wrap gap-2 md:ml-auto md:w-auto max-md:*:last:flex-1">{children}</div>;
}

export function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <InputGroup className="w-full bg-card md:w-72">
      <InputGroupAddon>
        <Icon name="search" />
      </InputGroupAddon>
      <InputGroupInput type="search" aria-label="Hľadať" placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} />
    </InputGroup>
  );
}

/** One-of filters with a count each. Swipes sideways on phones instead of wrapping into rows. */
export function FilterChips<F extends string>({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: F;
  onChange: (v: F) => void;
  options: { id: F; label: string; count: number; alert?: boolean }[];
}) {
  return (
    <ToggleGroup
      type="single"
      spacing={0.5}
      aria-label={label}
      value={value}
      // A single toggle group lets the active item be switched off; a filter always has one on.
      onValueChange={(v) => v && onChange(v as F)}
      className="max-w-full overflow-x-auto rounded-md bg-muted p-0.5 [scrollbar-width:none] max-md:w-full"
    >
      {options.map((o) => (
        <ToggleGroupItem
          key={o.id}
          value={o.id}
          // Same size and inset as Segmented: 24px items in a 2px-padded track, so it lines up with 28px fields.
          className="h-6! shrink-0 gap-1.5 rounded-sm! px-2.5! text-muted-foreground hover:bg-card/60 data-[state=on]:bg-card data-[state=on]:text-foreground data-[state=on]:shadow-xs"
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

/** Label / value pairs in the side panel. */
export function DetailList({ children }: { children: React.ReactNode }) {
  return <dl className="flex flex-col divide-y divide-border border-y">{children}</dl>;
}
export function Detail({ label, children, className }: { label: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <div className="grid gap-1 py-3 sm:grid-cols-[9rem_minmax(0,1fr)] sm:gap-3">
      <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
      <dd className={cn("min-w-0 text-xs/relaxed", className)}>{children}</dd>
    </div>
  );
}

/** A dash for an empty cell. */
export const Dash = () => <span className="text-muted-foreground">–</span>;

/** A second, quieter line under a cell's value. */
export function Sub({ children, className }: { children: React.ReactNode; className?: string }) {
  return <span className={cn("mt-0.5 block text-[0.6875rem] font-normal text-muted-foreground", className)}>{children}</span>;
}
