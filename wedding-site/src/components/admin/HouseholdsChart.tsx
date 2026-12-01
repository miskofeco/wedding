"use client";

import { Label, Pie, PieChart } from "recharts";
import type { InviteStatus } from "@/lib/records";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { plural } from "./format";
import { useReducedMotion } from "./motion";

const parts = [
  { key: "coming", label: "Prídu" },
  { key: "declined", label: "Neprídu" },
  { key: "waiting", label: "Čakáme" },
] as const;
const config = {
  coming: { label: "Prídu", color: "var(--coming)" },
  declined: { label: "Neprídu", color: "var(--declined)" },
  waiting: { label: "Čakáme", color: "var(--waiting)" },
} satisfies ChartConfig;
const SWATCH = { coming: "bg-coming", declined: "bg-declined", waiting: "bg-waiting" } as const;

/** Invitations by status: a donut with the share that answered in its hole, and a labelled count per status. */
export function HouseholdsChart({ status }: { status: Record<InviteStatus, number> }) {
  const reduced = useReducedMotion();
  const total = status.coming + status.declined + status.waiting;
  const answered = Math.round(((total - status.waiting) / Math.max(1, total)) * 100);
  const data = parts.filter((p) => status[p.key] > 0).map((p) => ({ key: p.key, value: status[p.key], fill: `var(--color-${p.key})` }));

  return (
    <div className="grid grid-cols-[minmax(0,9.5rem)_minmax(0,1fr)] items-center gap-5 sm:grid-cols-[minmax(0,11rem)_minmax(0,1fr)]">
      <ChartContainer
        config={config}
        className="adm-chart aspect-square w-full"
        initialDimension={{ width: 160, height: 160 }}
        role="img"
        aria-label={`Pozvánky: ${status.coming} prídu, ${status.declined} neprídu, ${status.waiting} bez odpovede; odpovedalo ${answered} %.`}
      >
        <PieChart>
          <ChartTooltip cursor={false} content={<ChartTooltipContent hideLabel nameKey="key" />} />
          <Pie
            data={data}
            dataKey="value"
            nameKey="key"
            innerRadius="68%"
            outerRadius="100%"
            paddingAngle={data.length > 1 ? 2 : 0}
            cornerRadius={4}
            stroke="var(--card)"
            strokeWidth={2}
            startAngle={90}
            endAngle={-270}
            isAnimationActive={!reduced}
            animationDuration={600}
          >
            <Label
              content={({ viewBox }) =>
                viewBox && "cx" in viewBox && "cy" in viewBox ? (
                  <text x={viewBox.cx} y={viewBox.cy} textAnchor="middle" dominantBaseline="middle">
                    <tspan x={viewBox.cx} y={(viewBox.cy ?? 0) - 6} className="adm-chart__big">
                      {answered} %
                    </tspan>
                    <tspan x={viewBox.cx} y={(viewBox.cy ?? 0) + 16} className="adm-chart__tick">
                      odpovedalo
                    </tspan>
                  </text>
                ) : null
              }
            />
          </Pie>
        </PieChart>
      </ChartContainer>
      <dl className="flex flex-col gap-2.5">
        {parts.map((p) => (
          <div key={p.key} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-baseline gap-x-2.5">
            <span aria-hidden="true" className={`size-2.5 translate-y-px rounded-[3px] ${SWATCH[p.key]}`} />
            <dt className="text-[0.8125rem] text-muted-foreground">{p.label}</dt>
            <dd className="text-[0.8125rem] font-semibold tabular-nums">{status[p.key]}</dd>
          </div>
        ))}
        <div className="mt-1 grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-2.5 border-t pt-2.5">
          <dt className="text-[0.8125rem] text-muted-foreground">{plural(total, ["Pozvánka", "Pozvánky", "Pozvánok"])} spolu</dt>
          <dd className="text-[0.8125rem] font-semibold tabular-nums">{total}</dd>
        </div>
      </dl>
    </div>
  );
}
