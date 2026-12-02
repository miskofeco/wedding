"use client";

import { Fragment, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { fold, SIDES, type Person } from "@/lib/records";
import { GUEST_FILTERS, readDiet, type Diet, type GuestFilter } from "@/lib/diet";
import { cn } from "cn";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dash, EmptyState, FilterChips, SearchBox, TableCard, Toolbar, ToolbarEnd } from "./DataTable";
import { DietEditor } from "./DietEditor";
import { DietMarks } from "./DietMarks";
import { plural } from "./format";
import { Named } from "./Initials";
import { Segmented } from "./Segmented";

type GroupBy = "household" | "group" | "side" | "none";

const FILTER_LABEL: Record<GuestFilter, string> = {
  all: "Všetci",
  kids: "Deti",
  noted: "So stravou",
  alert: "Alergie a intolerancie",
  vegetarian: "Vegetariánske",
  vegan: "Vegánske",
  gluten: "Bez lepku",
  lactose: "Bez laktózy",
  other: "Iné požiadavky",
};

const matches = (f: GuestFilter, p: Person, d: Diet): boolean => {
  switch (f) {
    case "all":
      return true;
    case "kids":
      return p.kid;
    case "noted":
      return d.noted;
    case "alert":
      return d.alert;
    case "vegetarian":
    case "vegan":
      return d.menu === f;
    case "gluten":
    case "lactose":
      return d.needs.includes(f);
    case "other":
      return d.other;
  }
};

const NO_GROUP: Record<Exclude<GroupBy, "none">, string> = { household: "Bez domácnosti", group: "Bez skupiny", side: "Bez strany" };

/**
 * Everyone coming, one row per person, with what each eats marked. Filters count every diet group,
 * and grouping by household, invite group or side shows each group's size and needs at a glance.
 */
export function GuestList({
  people,
  withInvites,
  versions,
}: {
  people: Person[];
  withInvites: boolean;
  /** Answer id → its `updatedAt`, so a diet edit can tell when the answer changed meanwhile. */
  versions: Record<string, string>;
}) {
  // The filter lives in the address (?strava=), so the overview's links, back/forward and a shared link all agree with the chips.
  const params = useSearchParams();
  const asked = params.get("strava");
  const filter: GuestFilter = GUEST_FILTERS.find((f) => f === asked) ?? "all";
  const setFilter = (f: GuestFilter) => {
    const url = new URL(window.location.href);
    if (f === "all") url.searchParams.delete("strava");
    else url.searchParams.set("strava", f);
    window.history.replaceState(null, "", url);
  };
  const [query, setQuery] = useState("");
  const [groupBy, setGroupBy] = useState<GroupBy>("household");
  const rows = useMemo(() => people.map((p) => ({ p, d: readDiet(p.dietary) })), [people]);

  const counts = useMemo(() => {
    const c = Object.fromEntries(GUEST_FILTERS.map((f) => [f, 0])) as Record<GuestFilter, number>;
    for (const { p, d } of rows) for (const f of GUEST_FILTERS) if (matches(f, p, d)) c[f]++;
    return c;
  }, [rows]);

  const q = fold(query);
  const shown = rows.filter(
    ({ p, d }) => matches(filter, p, d) && (!q || fold(`${p.name} ${p.household} ${p.group} ${p.dietary}`).includes(q)),
  );

  const keyOf = (p: Person): string =>
    groupBy === "household" ? p.household : groupBy === "group" ? p.group : groupBy === "side" ? (p.side ? SIDES[p.side] : "") : "";
  const groups = (() => {
    if (groupBy === "none") return [{ name: "", items: shown }];
    const m = new Map<string, typeof shown>();
    for (const r of shown) {
      const k = keyOf(r.p);
      m.set(k, [...(m.get(k) ?? []), r]);
    }
    return [...m.entries()]
      .sort(([a], [b]) => (a === "" ? 1 : b === "" ? -1 : a.localeCompare(b, "sk")))
      .map(([name, items]) => ({ name: name || NO_GROUP[groupBy], items }));
  })();

  const chips = GUEST_FILTERS.filter((f) => f === "all" || f === "noted" || f === "alert" || counts[f] > 0 || f === filter).map((f) => ({
    id: f,
    label: FILTER_LABEL[f],
    count: counts[f],
    alert: f === "alert" && counts.alert > 0,
  }));
  const groupOptions = [
    { value: "household" as const, label: "Domácnosti" },
    ...(withInvites ? [{ value: "group" as const, label: "Skupiny" }, { value: "side" as const, label: "Strany" }] : []),
    { value: "none" as const, label: "Bez" },
  ];
  const cols = 3 + Number(groupBy !== "household") + Number(withInvites && groupBy !== "side") + Number(withInvites && groupBy !== "group");
  let n = 0;

  return (
    <div className="flex flex-col gap-3">
      {/* Stays under the top bar while the list scrolls; the negative margin keeps the spacing it had. */}
      <div className="adm-noprint z-20 -my-2 flex flex-col gap-2 bg-card/95 px-(--card-spacing) py-2 phone:sticky phone:top-[calc(var(--adm-topbar-h)+var(--adm-safe-top))] phone:backdrop-blur-sm">
        <Toolbar>
          <SearchBox value={query} onChange={setQuery} placeholder="Meno, domácnosť, strava…" />
          <ToolbarEnd>
            <div className="flex items-center gap-2 text-xs text-muted-foreground max-md:w-full">
              <span aria-hidden="true" className="max-sm:hidden">
                Zoskupiť
              </span>
              <Segmented name="groupBy" label="Zoskupiť podľa" options={groupOptions} value={groupBy} onChange={setGroupBy} className="flex-nowrap max-md:w-full max-md:*:flex-1 max-md:*:justify-center" />
            </div>
          </ToolbarEnd>
        </Toolbar>
        <FilterChips label="Filtrovať hostí" value={filter} onChange={setFilter} options={chips} />
      </div>

      {shown.length === 0 ? (
        <EmptyState
          action={
            people.length > 0 && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setFilter("all");
                setQuery("");
              }}
            >
              Zobraziť všetkých
            </Button>
            )
          }
        >
          {people.length === 0 ? "Zatiaľ nikto nepotvrdil účasť." : "Tomuto výberu nezodpovedá nikto."}
        </EmptyState>
      ) : (
        <TableCard flush>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead scope="col" className="w-10 text-right text-muted-foreground">
                #
              </TableHead>
              <TableHead scope="col">Meno</TableHead>
              <TableHead scope="col">Strava a alergie</TableHead>
              {groupBy !== "household" && <TableHead scope="col">Domácnosť</TableHead>}
              {withInvites && groupBy !== "side" && <TableHead scope="col">Strana</TableHead>}
              {withInvites && groupBy !== "group" && <TableHead scope="col">Skupina</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {groups.map((g) => {
              const kids = g.items.filter((r) => r.p.kid).length;
              const noted = g.items.filter((r) => r.d.noted).length;
              const alert = g.items.filter((r) => r.d.alert).length;
              return (
                <Fragment key={g.name || "all"}>
                  {groupBy !== "none" && (
                    <TableRow data-group="" className="bg-muted/45 hover:bg-muted/45">
                      <TableCell colSpan={cols} className="py-2!">
                        <span className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                          <span className="text-[0.8125rem] font-semibold text-foreground">{g.name}</span>
                          <span className="text-xs text-muted-foreground tabular-nums">
                            {g.items.length} {plural(g.items.length, ["hosť", "hostia", "hostí"])}
                            {kids > 0 && ` · ${kids} ${plural(kids, ["dieťa", "deti", "detí"])}`}
                            {noted > 0 && ` · ${noted} so stravou`}
                          </span>
                          {alert > 0 && (
                            <Badge variant="declined" className="tabular-nums">
                              {alert} {plural(alert, ["alergia", "alergie", "alergií"])}
                            </Badge>
                          )}
                        </span>
                      </TableCell>
                    </TableRow>
                  )}
                  {g.items.map(({ p, d }) => {
                    n++;
                    const editor = (
                      <DietEditor answerId={p.answerId} slot={p.slot} version={versions[p.answerId] ?? ""} name={p.name} diet={d.noted ? p.dietary : ""} />
                    );
                    // On a phone card the hidden columns read as one quiet line beside the marks.
                    const meta = [
                      groupBy !== "household" && p.household,
                      withInvites && groupBy !== "side" && p.side && SIDES[p.side],
                      withInvites && groupBy !== "group" && p.group,
                    ]
                      .filter(Boolean)
                      .join(" · ");
                    return (
                      <TableRow
                        key={`${p.answerId}-${p.slot}`}
                        data-alert={d.alert || undefined}
                        // Phones: two lines, the name with its edit button, then the marks and the facts (~70px a person).
                        className={cn("phone:gap-y-1.5! phone:py-2.5!", d.alert && "bg-declined-soft/30 hover:bg-declined-soft/45")}
                      >
                        <TableCell className="text-right text-muted-foreground tabular-nums">{n}</TableCell>
                        <TableHead scope="row" className="h-auto py-2.5 font-semibold whitespace-normal">
                          <div className="phone:hidden">
                            <Named name={p.name} tone={d.alert ? "declined" : "neutral"}>
                              <span className="inline-flex flex-wrap items-center gap-1.5">
                                {p.name}
                                {p.kid && <Badge variant="info">dieťa</Badge>}
                              </span>
                            </Named>
                          </div>
                          <div className="hidden items-center gap-2 phone:flex">
                            <span className="inline-flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                              {p.name}
                              {p.kid && <Badge variant="info">dieťa</Badge>}
                            </span>
                            {/* The 44px button overhangs the line instead of making it taller. */}
                            <span className="-my-2.5 shrink-0">{editor}</span>
                          </div>
                        </TableHead>
                        <TableCell
                          data-label="Strava"
                          data-wide=""
                          data-empty={(!d.noted && !meta) || undefined}
                          className="whitespace-normal phone:before:hidden!"
                        >
                          <span className="flex items-start gap-2">
                            <span className="flex min-w-0 flex-1 flex-col gap-1 self-center">
                              <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                                {d.noted ? (
                                  <DietMarks diet={d} />
                                ) : (
                                  <span className="phone:hidden">
                                    <Dash />
                                  </span>
                                )}
                                {meta && <span className="hidden text-xs text-muted-foreground phone:inline">{meta}</span>}
                              </span>
                              {/* Marks say it all when every word was understood; the note shows when it has more. */}
                              {d.noted && (d.other || d.alert) && (
                                <span className="text-xs/relaxed whitespace-pre-line text-muted-foreground [overflow-wrap:anywhere]">{p.dietary}</span>
                              )}
                            </span>
                            <span className="shrink-0 phone:hidden">{editor}</span>
                          </span>
                        </TableCell>
                        {/* Phones show these in the line above, so the card stays two lines. */}
                        {groupBy !== "household" && (
                          <TableCell data-label="Domácnosť" className="whitespace-normal phone:hidden!">
                            {p.household}
                          </TableCell>
                        )}
                        {withInvites && groupBy !== "side" && (
                          <TableCell data-label="Strana" data-empty={!p.side || undefined} className="phone:hidden!">
                            {p.side ? SIDES[p.side] : <Dash />}
                          </TableCell>
                        )}
                        {withInvites && groupBy !== "group" && (
                          <TableCell data-label="Skupina" data-empty={!p.group || undefined} className="phone:hidden!">
                            {p.group || <Dash />}
                          </TableCell>
                        )}
                      </TableRow>
                    );
                  })}
                </Fragment>
              );
            })}
          </TableBody>
        </TableCard>
      )}
    </div>
  );
}
