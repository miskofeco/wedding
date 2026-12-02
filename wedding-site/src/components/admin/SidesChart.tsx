"use client";

import { useState } from "react";
import { SIDES, type Side, type SideSummary } from "@/lib/records";
import { Segmented } from "./Segmented";

const parts = [
  { key: "coming", label: "Prídu" },
  { key: "declined", label: "Neprídu" },
  { key: "waiting", label: "Čakáme" },
] as const;
const SWATCH = { coming: "bg-coming", declined: "bg-declined", waiting: "bg-waiting" } as const;
const VIEWS = [
  { value: "side", label: "Strana" },
  { value: "group", label: "Skupina" },
] as const;

type Row = SideSummary & { key: string; label: string };

/**
 * People per side or per invite group, split into coming / not coming / no reply yet.
 * Stacked bars on one shared scale, the number of each part written in its segment.
 */
export function SidesChart({ sides, groups }: { sides: Record<Side | "none", SideSummary>; groups: (SideSummary & { label: string })[] }) {
  const [view, setView] = useState<"side" | "group">("side");
  const rows: Row[] =
    view === "side"
      ? ([...(Object.keys(SIDES) as Side[]), "none"] as const)
          .map((k) => ({ key: k, label: k === "none" ? "Bez pozvánky" : SIDES[k], ...sides[k] }))
          .filter((r) => r.key !== "none" || r.coming + r.declined > 0)
      : groups.map((g) => ({ ...g, key: g.label }));
  const max = Math.max(1, ...rows.map((r) => r.coming + r.declined + r.waiting));
  const caption = view === "side" ? "Ľudia podľa strany" : "Ľudia podľa skupiny";

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <ul className="flex flex-wrap gap-x-3.5 gap-y-1 text-xs text-muted-foreground" aria-hidden="true">
          {parts.map((p) => (
            <li key={p.key} className="inline-flex items-center gap-1.5">
              <span className={`size-2.5 rounded-[3px] ${SWATCH[p.key]}`} />
              {p.label}
            </li>
          ))}
        </ul>
        <Segmented name="breakdown" options={VIEWS} value={view} onChange={setView} label="Rozdeliť podľa" />
      </div>
      <div className="flex flex-col gap-3.5" aria-hidden="true" key={view}>
        {rows.map((r, i) => {
          const total = r.coming + r.declined + r.waiting;
          return (
            <div className="flex flex-col gap-1.5" key={r.key}>
              <div className="flex items-baseline justify-between gap-3 text-[0.8125rem]">
                <span className="truncate font-medium">{r.label}</span>
                <span className="shrink-0 text-muted-foreground tabular-nums">
                  <strong className="font-semibold text-foreground">{r.coming}</strong>
                  {/* A +1 beyond the places reads „2 (1 navyše)“, not „2 z 1“. */}
                  {r.invited > 0 && (r.coming > r.invited ? ` (${r.coming - r.invited} navyše)` : ` z ${r.invited}`)}
                </span>
              </div>
              <span className="adm-bar flex h-2.5 overflow-hidden rounded-full bg-muted" style={{ "--i": i } as React.CSSProperties}>
                <span className="flex gap-0.5" style={{ width: `${(total / max) * 100}%` }}>
                  {parts.map((p) =>
                    r[p.key] > 0 ? (
                      <span
                        key={p.key}
                        className={`min-w-1 first:rounded-l-full last:rounded-r-full ${SWATCH[p.key]}`}
                        style={{ flexGrow: r[p.key] }}
                        title={`${r.label}: ${p.label.toLowerCase()} ${r[p.key]}`}
                      />
                    ) : null,
                  )}
                </span>
              </span>
              <span className="flex gap-3 text-[0.6875rem] text-muted-foreground tabular-nums">
                {parts.map((p) => (r[p.key] > 0 ? <span key={p.key}>{`${p.label} ${r[p.key]}`}</span> : null))}
              </span>
            </div>
          );
        })}
      </div>
      <table className="sr-only">
        <caption>{caption}</caption>
        <thead>
          <tr>
            <th scope="col">{view === "side" ? "Strana" : "Skupina"}</th>
            {parts.map((p) => (
              <th scope="col" key={p.key}>
                {p.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key}>
              <th scope="row">{r.label}</th>
              <td>{r.coming}</td>
              <td>{r.declined}</td>
              <td>{r.waiting}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
