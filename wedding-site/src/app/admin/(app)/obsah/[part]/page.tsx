import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { site } from "@/content";
import { requireAdmin } from "@/lib/auth";
import { readContent } from "@/lib/content";
import { dbConfigured } from "@/lib/db";
import { DetailsEditor, FaqEditor, ProgrammeEditor, RequestsEditor } from "@/components/admin/ContentEditors";
import { Notice, Page, PageHead } from "@/components/admin/PageHead";
import { cn } from "cn";

const parts = {
  program: { label: "Program", sub: "Chvíle dňa v poradí, ako idú za sebou. Cesta na webe vedie cez ne." },
  prosby: { label: "Pár prosieb", sub: "Prosby na hostí v poradí dňa, medzi miestami a mapou." },
  otazky: { label: "Časté otázky", sub: "Otázky a odpovede v sekcii „Časté otázky“." },
  udaje: { label: "Termín a časy", sub: "Termín odpovedí a časy na paneloch miest." },
} as const;
type Part = keyof typeof parts;
const isPart = (p: string): p is Part => p in parts;

export async function generateMetadata({ params }: { params: Promise<{ part: string }> }): Promise<Metadata> {
  const { part } = await params;
  return { title: isPart(part) ? `${parts[part].label} · Obsah webu` : "Obsah webu" };
}

/** Editors for the parts of the guest site the couple changes themselves. */
export default async function ContentPage({ params }: { params: Promise<{ part: string }> }) {
  await requireAdmin(); // see loadBoard
  const { part } = await params;
  if (!isPart(part)) notFound();
  const { content, updatedAt } = await readContent();

  return (
    <Page narrow>
      <PageHead title="Obsah webu" sub={parts[part].sub} />
      {/* Drawn like shadcn TabsList, but each part is its own page, so these are links. */}
      <nav className="w-fit max-w-full overflow-x-auto rounded-md bg-muted p-0.5 [scrollbar-width:none]" aria-label="Časti webu">
        <ul className="flex gap-0.5">
          {(Object.keys(parts) as Part[]).map((p) => (
            <li key={p} className="shrink-0">
              <Link
                href={`/admin/obsah/${p}`}
                aria-current={p === part ? "page" : undefined}
                className={cn(
                  "inline-flex h-7 items-center rounded-sm px-3 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground max-md:h-11 touch:h-11",
                  p === part && "bg-card text-foreground shadow-xs",
                )}
              >
                {parts[p].label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      {!dbConfigured() && (
        <Notice>
          <strong>Databáza nie je pripojená,</strong> úpravy sa nedajú uložiť. Web zatiaľ ukazuje obsah zo súborov.
        </Notice>
      )}
      {part === "program" && <ProgrammeEditor initial={content.programme} updatedAt={updatedAt.programme} />}
      {part === "prosby" && <RequestsEditor initial={content.requests} updatedAt={updatedAt.requests} />}
      {part === "otazky" && <FaqEditor initial={content.faq} updatedAt={updatedAt.faq} />}
      {part === "udaje" && <DetailsEditor initial={content.details} updatedAt={updatedAt.details} weddingDay={site.date} />}
    </Page>
  );
}
