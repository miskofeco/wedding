import type { CSSProperties } from "react";
import Link from "next/link";
import { faq as defaultFaq } from "@/content";
import { getSiteContent } from "@/lib/content";
import { art } from "@/lib/art";
import { tie } from "@/lib/format";
import { Drawing } from "../Drawing";
import { Write } from "../Write";

// Answers that point to a section of the page, matched by the question's `id` (its text is edited in /admin).
const ANSWER_LINKS: Record<string, { href: string; label: string }> = {
  oblecenie: { href: "#farby", label: "Pozrieť farby" },
};

export async function Faq() {
  const { faq } = await getSiteContent();
  return (
    <section className="faq" id="otazky" aria-labelledby="faq-h">
      <div className="wrap">
        <div className="sec-head" data-rv-group="">
          <h2 id="faq-h" className="rv rv--write">
            <Write text="Časté otázky" />
          </h2>
          <Drawing className="sprig rv rv--ink" src={art("rose-border", "black")} style={{ "--d": "450ms" } as CSSProperties} />
          <p className="lead rv rv--write" style={{ "--d": "400ms" } as CSSProperties}>
            <Write mode="prose" text="Ak tu odpoveď nenájdete, napíšte nám. Radi odpovieme." />
          </p>
          <p className="rv rv--brush" style={{ "--d": "900ms" } as CSSProperties}>
            <Link className="btn" href="/rsvp#odkaz" style={{ "--c": "var(--peony)" } as CSSProperties}>
              Napísať nám
            </Link>
          </p>
        </div>
        <div className="faq__list" data-rv-stagger="50">
          {faq.map((q) => {
            // FAQ saved in /admin before questions had ids: find the id by the default question's text.
            const id = q.id ?? defaultFaq.find((d) => d.question === q.question)?.id;
            const link = id ? ANSWER_LINKS[id] : undefined;
            return (
              <details className="rv rv--brush" key={q.question}>
                <summary>{tie(q.question)}</summary>
                <p>
                  <Write mode="prose" text={q.answer ? tie(q.answer) : "Odpoveď doplníme."} />
                </p>
                {link && (
                  <a className="link faq__link" href={link.href}>
                    {link.label}
                  </a>
                )}
              </details>
            );
          })}
        </div>
      </div>
    </section>
  );
}
