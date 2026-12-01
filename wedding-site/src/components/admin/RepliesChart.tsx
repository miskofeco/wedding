"use client";

import { useId, useState } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ReferenceLine, XAxis, YAxis } from "recharts";
import type { DayCount } from "@/lib/records";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { formatDay, plural } from "./format";
import { useReducedMotion } from "./motion";
import { Segmented } from "./Segmented";

const config = {
  people: { label: "Prídu spolu", color: "var(--coming)" },
  yes: { label: "Áno", color: "var(--coming)" },
  no: { label: "Nie", color: "var(--declined)" },
} satisfies ChartConfig;

const VIEWS = [
  { value: "people", label: "Hostia" },
  { value: "daily", label: "Odpovede" },
] as const;

const short = (day: string) => formatDay(day).replace(/ \d{4}$/, "");

/**
 * Confirmed guests over time (running total, the invited total dashed, the RSVP
 * deadline marked), or the replies of each day as yes/no bars.
 */
export function RepliesChart({ days, invited, deadline }: { days: DayCount[]; invited: number; deadline: string | null }) {
  const [view, setView] = useState<"people" | "daily">("people");
  const reduced = useReducedMotion();
  const gradient = useId().replace(/:/g, "");

  if (days.length === 0) {
    return <p className="text-[0.8125rem]/relaxed text-muted-foreground">Graf sa ukáže po prvej odpovedi.</p>;
  }

  const last = days[days.length - 1];
  const yes = days.reduce((n, d) => n + d.yes, 0);
  const no = days.reduce((n, d) => n + d.no, 0);
  const top = Math.max(4, invited, last.people);
  const step = top <= 10 ? 2 : top <= 40 ? 10 : top <= 120 ? 20 : 50;
  const yMax = Math.ceil(top / step) * step;
  const ticks = Array.from({ length: yMax / step + 1 }, (_, i) => i * step);
  const yWidth = yMax >= 100 ? 44 : 36;
  const inRange = deadline && deadline >= days[0].day && deadline <= last.day;
  const axis = { tickLine: false, axisLine: false, tickMargin: 8 } as const;
  const tooltip = (
    <ChartTooltip
      cursor={view === "people" ? { strokeDasharray: "3 3" } : { fill: "var(--muted)", radius: 4 }}
      content={<ChartTooltipContent indicator={view === "people" ? "line" : "dot"} labelFormatter={(_, p) => formatDay(String(p?.[0]?.payload?.day ?? ""))} />}
    />
  );

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="text-[0.8125rem] text-muted-foreground">
          {view === "people" ? (
            <>
              <strong className="font-semibold text-foreground tabular-nums">{last.people}</strong>{" "}
              {plural(last.people, ["hosť potvrdil", "hostia potvrdili", "hostí potvrdilo"])}
              {invited > 0 && <> z {invited} pozvaných</>}
            </>
          ) : (
            <>
              <strong className="font-semibold text-foreground tabular-nums">{yes + no}</strong> {plural(yes + no, ["odpoveď", "odpovede", "odpovedí"])}:{" "}
              {yes} áno · {no} nie
            </>
          )}
        </p>
        <Segmented name={`view-${gradient}`} options={VIEWS} value={view} onChange={setView} label="Zobraziť graf" />
      </div>

      <ChartContainer
        config={config}
        className="adm-chart aspect-auto h-52 w-full md:h-64"
        role="img"
        aria-label={
          view === "people"
            ? `Potvrdení hostia: ${last.people} k ${formatDay(last.day)}${invited ? `, pozvaných ${invited}` : ""}.`
            : `Odpovede podľa dňa: spolu ${yes} áno a ${no} nie od ${formatDay(days[0].day)}.`
        }
      >
        {view === "people" ? (
          <AreaChart data={days} margin={{ top: 18, right: 8, left: -8, bottom: 0 }} accessibilityLayer>
            <defs>
              <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--color-people)" stopOpacity={0.28} />
                <stop offset="100%" stopColor="var(--color-people)" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} strokeDasharray="3 3" />
            <XAxis dataKey="day" {...axis} minTickGap={28} tickFormatter={short} />
            <YAxis {...axis} width={yWidth} allowDecimals={false} domain={[0, yMax]} ticks={ticks} />
            {invited > 0 && (
              <ReferenceLine
                y={invited}
                className="adm-chart__ref"
                label={{ value: `Pozvaných ${invited}`, position: "insideTopRight", className: "adm-chart__ref-label", offset: 6 }}
              />
            )}
            {inRange && <ReferenceLine x={deadline} className="adm-chart__ref" label={{ value: "Termín", position: "insideTopLeft", className: "adm-chart__ref-label" }} />}
            {tooltip}
            <Area
              dataKey="people"
              type="monotone"
              stroke="var(--color-people)"
              strokeWidth={2}
              fill={`url(#${gradient})`}
              dot={false}
              activeDot={{ r: 5, strokeWidth: 2, stroke: "var(--card)" }}
              isAnimationActive={!reduced}
              animationDuration={600}
              animationEasing="ease-out"
            />
          </AreaChart>
        ) : (
          <BarChart data={days} margin={{ top: 18, right: 8, left: -8, bottom: 0 }} accessibilityLayer barCategoryGap="22%">
            <CartesianGrid vertical={false} strokeDasharray="3 3" />
            <XAxis dataKey="day" {...axis} minTickGap={28} tickFormatter={short} />
            <YAxis {...axis} width={36} allowDecimals={false} />
            {tooltip}
            <Bar dataKey="yes" stackId="d" fill="var(--color-yes)" radius={0} isAnimationActive={!reduced} animationDuration={400} />
            <Bar dataKey="no" stackId="d" fill="var(--color-no)" radius={[3, 3, 0, 0]} isAnimationActive={!reduced} animationDuration={400} />
          </BarChart>
        )}
      </ChartContainer>
      {view === "daily" && (
        <ul className="flex gap-4 text-xs text-muted-foreground" aria-hidden="true">
          <li className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-[3px] bg-coming" />
            Áno
          </li>
          <li className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-[3px] bg-declined" />
            Nie
          </li>
        </ul>
      )}
    </div>
  );
}
