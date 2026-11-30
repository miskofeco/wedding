import { SIDES, type Side, type SideSummary } from "@/lib/records";

const parts = [
  { key: "coming", label: "Prídu", tone: "coming" },
  { key: "declined", label: "Neprídu", tone: "declined" },
  { key: "waiting", label: "Čakáme", tone: "waiting" },
] as const;
const SWATCH = { coming: "bg-coming", declined: "bg-declined", waiting: "bg-waiting" } as const;

/** People per side, split into coming / not coming / no reply yet. Stacked bars on one shared scale. */
export function SidesChart({ sides }: { sides: Record<Side | "none", SideSummary> }) {
  const rows = ([...(Object.keys(SIDES) as Side[]), "none"] as const)
    .map((k) => ({ key: k, label: k === "none" ? "Bez pozvánky" : SIDES[k], ...sides[k] }))
    .filter((r) => r.key !== "none" || r.coming + r.declined > 0);
  const max = Math.max(1, ...rows.map((r) => r.coming + r.declined + r.waiting));

  return (
    <div className="flex flex-col gap-3.5">
      <ul className="flex flex-wrap gap-x-3.5 gap-y-1 text-[0.6875rem] text-muted-foreground" aria-hidden="true">
        {parts.map((p) => (
          <li key={p.key} className="inline-flex items-center gap-1.5">
            <span className={`size-2.5 rounded-[3px] ${SWATCH[p.tone]}`} />
            {p.label}
          </li>
        ))}
      </ul>
      <div className="flex flex-col gap-2.5" aria-hidden="true">
        {rows.map((r) => {
          const total = r.coming + r.declined + r.waiting;
          return (
            <div className="grid grid-cols-[5.75rem_minmax(0,1fr)_2rem] items-center gap-2.5 text-xs" key={r.key}>
              <span className="font-medium text-muted-foreground">{r.label}</span>
              <span className="flex h-6 min-w-1.5 gap-0.5" style={{ width: `${(total / max) * 100}%` }}>
                {parts.map((p) =>
                  r[p.key] > 0 ? (
                    <span
                      key={p.key}
                      className={`flex min-w-1 items-center justify-center rounded-sm text-[0.6875rem] font-semibold ${SWATCH[p.tone]} ${p.tone === "coming" ? "text-primary-foreground" : "text-foreground"}`}
                      style={{ flexGrow: r[p.key] }}
                      title={`${r.label}: ${p.label.toLowerCase()} ${r[p.key]}`}
                    >
                      {r[p.key] / max > 0.07 ? r[p.key] : ""}
                    </span>
                  ) : null,
                )}
              </span>
              <span className="text-right font-semibold tabular-nums">{total}</span>
            </div>
          );
        })}
      </div>
      <table className="sr-only">
        <caption>Ľudia podľa strany</caption>
        <thead>
          <tr>
            <th scope="col">Strana</th>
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
