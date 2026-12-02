import type { Metadata } from "next";
import Link from "next/link";
import { site } from "@/content";
import { groupOf, householdOf, personKey, PLACE_LABEL, resolveLodging, summarizeLodging } from "@/lib/lodging";
import { formatDay, plural } from "@/components/admin/format";
import { Icon, type IconName } from "@/components/admin/Icon";
import { LodgingAdd } from "@/components/admin/LodgingAdd";
import { LodgingList } from "@/components/admin/LodgingList";
import { LodgingOverview } from "@/components/admin/LodgingOverview";
import { StaleLodging } from "@/components/admin/StaleLodging";
import { IconTile, Notice, Page, PageHead, Panel } from "@/components/admin/PageHead";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { loadBoard, loadLodging } from "../../data";

export const metadata: Metadata = { title: "Ubytovanie" };

/**
 * Who sleeps over after the wedding, where, and who pays: the households that asked in the RSVP,
 * plus the couple's own changes. For booking the guesthouse and settling the bill.
 */
export default async function LodgingPage() {
  const [board, stored] = await Promise.all([loadBoard(), loadLodging()]);
  const l = resolveLodging(board.guests.people, board.answers, stored.ok ? stored.data : [], board.invites);
  const named = new Map(board.invites.map((i) => [i.id, i.household]));
  const s = summarizeLodging(l.staying);
  const staying = [...l.staying].sort((a, b) => a.household.localeCompare(b.household, "sk") || Number(a.kid) - Number(b.kid));
  const candidates = l.candidates.map((p) => ({
    key: personKey(p),
    name: p.name,
    kid: p.kid,
    household: householdOf(p, named),
    groupKey: groupOf(p),
  }));

  return (
    <Page className="adm-print">
      <PageHead title="Ubytovanie" sub={`Noc po svadbe · stav k ${formatDay(new Date().toISOString().slice(0, 10))} · svadba ${site.dateLabel}`}>
        <Button asChild variant="outline" className="adm-noprint adm-press max-md:min-h-11">
          <a href="/admin/export/ubytovanie" download>
            <Icon name="download" data-icon="inline-start" />
            CSV
          </a>
        </Button>
        {stored.ok && <LodgingAdd candidates={candidates} />}
      </PageHead>

      {!stored.ok && (
        <Notice>
          <strong>Ubytovanie sa nedá upravovať.</strong>{" "}
          {stored.error === "not_configured"
            ? "Databáza nie je pripojená."
            : "Tabuľka ubytovania v databáze chýba alebo neodpovedá. Ak ste práve nasadili novú verziu, treba v Supabase spustiť migráciu (DEPLOYMENT.md)."}{" "}
          Zatiaľ vidíte iba hostí, ktorí penzión chceli v odpovedi.
        </Notice>
      )}

      {stored.ok && l.stale.length > 0 && <StaleLodging rows={l.stale.map((r) => ({ id: r.id, name: r.name, place: r.place ? PLACE_LABEL[r.place] : "" }))} />}

      <Card className="py-3" role="region" aria-label="Súhrn">
        <CardContent>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3 lg:grid-cols-5">
            {(
              [
                { n: s.people, icon: "bed", label: `${plural(s.people, ["človek", "ľudia", "ľudí"])} na ubytovaní` },
                { n: s.households, icon: "home", label: plural(s.households, ["domácnosť", "domácnosti", "domácností"]) },
                { n: s.kids, icon: "child", label: `z toho ${plural(s.kids, ["dieťa", "deti", "detí"])}` },
                { n: s.byPayer.us, icon: "check", label: plural(s.byPayer.us, ["človek, za ktorého platíme", "ľudia, za ktorých platíme", "ľudí, za ktorých platíme"]) },
                { n: s.byPlace[""], icon: "warning", label: "ešte bez miesta" },
              ] satisfies { n: number; icon: IconName; label: string }[]
            ).map((f) => (
              <div key={f.icon} className="flex items-center gap-3">
                <IconTile name={f.icon} className="size-9 rounded-[10px]" />
                <div className="flex min-w-0 flex-col">
                  <dt className="order-2 text-xs text-muted-foreground">{f.label}</dt>
                  <dd className="font-heading text-2xl leading-tight font-semibold tabular-nums lining-nums">{f.n}</dd>
                </div>
              </div>
            ))}
          </dl>
        </CardContent>
      </Card>

      <Panel
        id="lodging-overview-h"
        anchor="prehlad"
        className="scroll-mt-4"
        icon="bed"
        title="Prehľad ubytovania"
        description="Koľko ľudí spí kde a kto za nich platí. Riadok otvorí zoznam týchto ľudí."
      >
        <LodgingOverview staying={l.staying} />
      </Panel>

      <Panel
        id="lodging-list-h"
        anchor="zoznam"
        className="scroll-mt-4"
        icon="people"
        title="Kto spí kde"
        description={
          stored.ok ? (
            <>
              Každá zmena sa uloží hneď. V riadku domácnosti nastavíte miesto a platenie všetkým naraz. Hostia, ktorí prídu, ale penzión nechceli, sú v
              „Pridať hostí“, rovnako ako tí, ktorých odoberiete.{" "}
              <Link href="/admin/zoznam" className="font-medium underline underline-offset-3">
                Všetci hostia
              </Link>
            </>
          ) : undefined
        }
      >
        {stored.ok ? <LodgingList staying={staying} /> : <ReadOnly names={staying.map((x) => x.name)} />}
      </Panel>
    </Page>
  );
}

function ReadOnly({ names }: { names: string[] }) {
  return (
    <CardContent>
      <p className="text-[0.8125rem]/relaxed">{names.length ? names.join(", ") : "Nikto."}</p>
    </CardContent>
  );
}
