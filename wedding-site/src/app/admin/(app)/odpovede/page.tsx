import type { Metadata } from "next";
import { AnswersTable } from "@/components/admin/AnswersTable";
import { plural, things } from "@/components/admin/format";
import { Notice, Page, PageHead } from "@/components/admin/PageHead";
import { loadBoard } from "../../data";

export const metadata: Metadata = { title: "Odpovede" };

export default async function AnswersPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const board = await loadBoard();
  const q = await searchParams;
  const id = typeof q.id === "string" ? q.id : null;
  const s = board.summary;
  return (
    <Page>
      <PageHead
        title="Odpovede"
        sub={[
          `${s.households} ${plural(s.households, ["domácnosť príde", "domácnosti prídu", "domácností príde"])} (${s.guests} ${plural(s.guests, ["človek", "ľudia", "ľudí"])})`,
          `${s.declinedHouseholds} ${plural(s.declinedHouseholds, ["domácnosť nepríde", "domácnosti neprídu", "domácností nepríde"])}`,
          // Several „nie“ can come from one household; say so when the numbers differ.
          s.declinedAnswers !== s.declinedHouseholds && `${s.declinedAnswers} ${plural(s.declinedAnswers, ["odpoveď", "odpovede", "odpovedí"])} „nie“`,
          s.reviews > 0 && `${things(s.reviews)} na kontrolu`,
        ]
          .filter(Boolean)
          .join(" · ")}
      />
      {board.db !== "ok" && (
        <Notice>
          <strong>Odpovede sa nepodarilo načítať.</strong> {board.db === "not_configured" ? "Databáza nie je pripojená." : "Skúste obnoviť stránku."}
        </Notice>
      )}
      <AnswersTable
        answers={board.answers}
        invites={board.invites}
        guests={board.guests}
        initialOpen={q.nova === "1" ? "new" : id}
        initialFilter={q.filter === "kontrola" ? "review" : q.filter === "bez" ? "unlinked" : "all"}
      />
    </Page>
  );
}
