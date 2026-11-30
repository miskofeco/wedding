"use client";

import { cn } from "@/lib/utils";
import { TableHead } from "@/components/ui/table";
import { Icon } from "./Icon";

export interface Sort<K extends string> {
  key: K;
  dir: "asc" | "desc";
}

/** A column header that sorts the table; a second click flips the direction. */
export function SortHeader<K extends string>({
  label,
  k,
  sort,
  onSort,
  num,
}: {
  label: string;
  k: K;
  sort: Sort<K>;
  onSort: (s: Sort<K>) => void;
  num?: boolean;
}) {
  const active = sort.key === k;
  return (
    <TableHead
      scope="col"
      className={num ? "text-right" : undefined}
      aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : undefined}
    >
      <button
        type="button"
        className={cn(
          "-mx-1 inline-flex items-center gap-1 rounded-sm px-1 py-0.5 text-muted-foreground hover:text-foreground [&_svg]:size-3.5",
          active && "text-foreground",
        )}
        onClick={() => onSort({ key: k, dir: active && sort.dir === "desc" ? "asc" : active ? "desc" : num || k === "submitted" ? "desc" : "asc" })}
      >
        {label}
        <Icon name={active ? (sort.dir === "asc" ? "up" : "down") : "sort"} className={active ? undefined : "opacity-50"} />
      </button>
    </TableHead>
  );
}
