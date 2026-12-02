import type { Metadata } from "next";
import Link from "next/link";
import { cn } from "cn";
import { ACTIONS, type Action, type ActivityEntry, type Actor } from "@/lib/activity";
import { stampParts } from "@/lib/format";
import { plural } from "@/components/admin/format";
import { Icon, type IconName } from "@/components/admin/Icon";
import { EmptyLine, Notice, Page, PageHead } from "@/components/admin/PageHead";
import { actorName, WhoDisc } from "@/components/admin/Who";
import { Card, CardContent } from "@/components/ui/card";
import { loadActivity, loadBoard } from "../../data";

export const metadata: Metadata = { title: "Aktivita" };

/** The log keeps more, the page shows the newest ones. */
const SHOWN = 500;

const FILTERS = [
  { value: "", label: "Všetko" },
  { value: "baska", label: "Baška" },
  { value: "misko", label: "Miško" },
  { value: "hostia", label: "Hostia" },
] as const;
type Filter = (typeof FILTERS)[number]["value"];
const matches = (f: Filter, actor: Actor) => (f === "" ? true : f === "hostia" ? actor === "guest" : actor === f);

const CONTENT: Record<string, string> = { programme: "Program", requests: "Pár prosieb", faq: "Časté otázky", details: "Termín a časy" };

/** A glyph for the kind of change, on the corner of the disc. */
function glyph(action: Action): IconName {
  if (action === "login.failed" || action === "rsvp.wrong_code") return "warning";
  if (action === "login") return "check";
  if (action === "logout" || action === "sessions.revoke") return "logout";
  const [area] = action.split(".");
  const by: Record<string, IconName> = { answer: "answers", review: "checklist", invite: "invites", lodging: "bed", sheet: "sheet", content: "content", rsvp: "message" };
  return by[area] ?? "clock";
}

const alarming = (a: Action) => a === "login.failed" || a === "rsvp.wrong_code";

/** The short note, in words: counts and a guest's yes or no, never a name. */
function detailText(e: ActivityEntry): string {
  const n = Number(e.detail.replace("+", ""));
  if (e.action === "rsvp.submit") {
    if (e.detail === "nie") return "nepríde";
    const people = Number(e.detail.split("·")[1]);
    return people ? `príde · ${people} ${plural(people, ["osoba", "osoby", "osôb"])}` : "príde";
  }
  if (e.action === "invite.bulk" && n) return `${n} ${plural(n, ["pozvánka", "pozvánky", "pozvánok"])}`;
  if (e.action === "invite.add_people" && n) return `+${n} ${plural(n, ["osoba", "osoby", "osôb"])}`;
  if (e.action.startsWith("lodging.") && n) return `${n} ${plural(n, ["osoba", "osoby", "osôb"])}`;
  return e.detail;
}

const dayName = new Intl.DateTimeFormat("sk-SK", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Bratislava" });
const dayKey = (iso: string) => {
  const p = stampParts(iso);
  return p ? `${p.year}-${p.month}-${p.day}` : "";
};

/**
 * Who changed what and when: every admin change and every guest step on /rsvp.
 * Guests are anonymous here; records show by their current name while they exist.
 */
export default async function ActivityPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [board, log, q] = await Promise.all([loadBoard(), loadActivity(SHOWN), searchParams]);
  const filter: Filter = FILTERS.find((f) => f.value === q.kto)?.value ?? "";

  const names = new Map<string, string>([
    ...board.answers.map((a) => [a.id, a.name] as const),
    ...board.invites.map((i) => [i.id, i.household] as const),
    ...Object.entries(CONTENT),
  ]);
  // Guest steps stay anonymous even though their answer is known.
  const target = (e: ActivityEntry) => (e.actor === "guest" ? "" : (names.get(e.target) ?? ""));

  const entries = (log ?? []).filter((e) => matches(filter, e.actor));
  const counts = Object.fromEntries(FILTERS.map((f) => [f.value, (log ?? []).filter((e) => matches(f.value, e.actor)).length]));

  const now = new Date();
  const today = dayKey(now.toISOString());
  const yesterday = dayKey(new Date(now.getTime() - 86_400_000).toISOString());
  const days: { key: string; title: string; items: ActivityEntry[] }[] = [];
  for (const e of entries) {
    const key = dayKey(e.at);
    let day = days.at(-1);
    if (day?.key !== key) {
      const long = dayName.format(new Date(e.at));
      day = { key, title: key === today ? "Dnes" : key === yesterday ? "Včera" : long[0].toUpperCase() + long.slice(1), items: [] };
      days.push(day);
    }
    day.items.push(e);
  }

  return (
    <Page narrow className="max-w-3xl">
      <PageHead title="Aktivita" sub="Kto čo zmenil a kedy. Hostia sú v zázname anonymní: bez mena a adresy." />

      {log === null && (
        <Notice>
          Záznam aktivity sa nepodarilo načítať. Ak je to nová inštalácia, chýba tabuľka <code className="font-mono">activity</code> (migrácia v{" "}
          <code className="font-mono">supabase/migrations</code>). Všetko ostatné funguje ďalej.
        </Notice>
      )}

      <nav aria-label="Kto" className="-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
        <ul className="inline-flex gap-0.5 rounded-lg bg-muted p-0.5">
          {FILTERS.map((f) => {
            const on = f.value === filter;
            return (
              <li key={f.value}>
                <Link
                  href={f.value ? `/admin/aktivita?kto=${f.value}` : "/admin/aktivita"}
                  aria-current={on ? "page" : undefined}
                  className={cn(
                    "inline-flex min-h-11 items-center gap-2 rounded-md px-3.5 text-[0.8125rem] font-medium whitespace-nowrap text-muted-foreground transition-colors duration-150 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none md:min-h-9 touch:min-h-11",
                    on && "bg-card text-foreground shadow-xs",
                  )}
                >
                  {f.label}
                  <span className="text-xs text-muted-foreground tabular-nums">{counts[f.value]}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      {log !== null && entries.length === 0 && (
        <Card>
          <CardContent>
            <EmptyLine className="text-[0.8125rem]">
              {filter ? "V tomto výbere zatiaľ nič nie je." : "Zatiaľ sa nič nestalo. Prvé zmeny a odpovede sa tu ukážu hneď, ako prídu."}
            </EmptyLine>
          </CardContent>
        </Card>
      )}

      {days.map((day) => (
        <section key={day.key} aria-labelledby={`den-${day.key}`} className="flex flex-col gap-2">
          <h2 id={`den-${day.key}`} className="flex items-baseline justify-between gap-3 px-1 pt-2">
            <span className="font-heading text-xl font-semibold tracking-tight">{day.title}</span>
            <span className="text-xs text-muted-foreground tabular-nums">
              {day.items.length} {plural(day.items.length, ["záznam", "záznamy", "záznamov"])}
            </span>
          </h2>
          <Card className="py-0">
            {/* The day's lines rise in one after another as the page arrives. */}
            <ol className="adm-rise divide-y divide-border">
              {day.items.map((e) => {
                const what = target(e);
                const note = detailText(e);
                const p = stampParts(e.at);
                return (
                  <li key={e.id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-3 px-4 py-3.5 md:gap-x-3.5 md:px-5">
                    <span className="relative">
                      <WhoDisc actor={e.actor} />
                      <span
                        aria-hidden="true"
                        className={cn(
                          "absolute -right-1 -bottom-1 grid size-5 place-items-center rounded-full bg-card text-muted-foreground ring-2 ring-card",
                          alarming(e.action) && "text-destructive",
                        )}
                      >
                        <Icon name={glyph(e.action)} size={12} />
                      </span>
                    </span>
                    <span className="flex min-w-0 flex-col gap-0.5">
                      <span className={cn("text-sm/snug font-medium text-pretty [overflow-wrap:anywhere]", alarming(e.action) && "text-destructive")}>
                        {ACTIONS[e.action]}
                        {what && <span className="font-normal text-muted-foreground"> · {what}</span>}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {actorName(e.actor)}
                        {note && <> · {note}</>}
                      </span>
                    </span>
                    <time dateTime={e.at} className="pt-0.5 text-xs text-muted-foreground tabular-nums">
                      {p ? `${p.hour}:${p.minute}` : ""}
                    </time>
                  </li>
                );
              })}
            </ol>
          </Card>
        </section>
      ))}

      {(log?.length ?? 0) >= SHOWN && <EmptyLine className="px-1">Zobrazuje sa posledných {SHOWN} záznamov.</EmptyLine>}
    </Page>
  );
}
