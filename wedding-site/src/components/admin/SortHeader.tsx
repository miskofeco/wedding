"use client";

import { useId } from "react";
import { cn } from "cn";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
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

/**
 * Phones only: the table's sort as one select, since the column headers that sort it are
 * hidden with the table there. Shares the sort state with `SortHeader`. The line also says
 * how many rows the filters left (`children`).
 */
export function SortSelect<K extends string>({
  sort,
  onSort,
  options,
  children,
}: {
  sort: Sort<K>;
  onSort: (s: Sort<K>) => void;
  options: { key: K; dir: Sort<K>["dir"]; label: string }[];
  children?: React.ReactNode;
}) {
  const id = useId();
  const value = `${sort.key}:${sort.dir}`;
  return (
    <div className="hidden items-center justify-between gap-3 phone:flex">
      <p className="min-w-0 text-xs text-muted-foreground tabular-nums">{children}</p>
      <div className="flex shrink-0 items-center gap-2">
        <label htmlFor={id} className="text-xs font-medium text-muted-foreground">
          Zoradiť
        </label>
        <NativeSelect
          id={id}
          value={value}
          onChange={(e) => {
            const [key, dir] = e.target.value.split(":") as [K, Sort<K>["dir"]];
            onSort({ key, dir });
          }}
        >
          {/* A sort picked on a wide screen that the list doesn't name still shows as chosen. */}
          {!options.some((o) => `${o.key}:${o.dir}` === value) && <NativeSelectOption value={value}>Vlastné</NativeSelectOption>}
          {options.map((o) => (
            <NativeSelectOption key={`${o.key}:${o.dir}`} value={`${o.key}:${o.dir}`}>
              {o.label}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </div>
    </div>
  );
}
