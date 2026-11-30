import type { CSSProperties } from "react";
import Link from "next/link";
import { getSiteContent } from "@/lib/content";
import { art } from "@/lib/art";
import { tie } from "@/lib/format";
import { Drawing } from "../Drawing";
import { Write } from "../Write";

// Answers that point to a section of the page, matched by the question's text (the answers themselves are edited in /admin).
const ANSWER_LINKS: Record<string, { href: string; label: string }> = {
  "Čo si obliecť?": { href: "#farby", label: "Pozrieť farby" },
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
          {faq.map((q) => (
            <details className="rv rv--brush" key={q.question}>
              <summary>{tie(q.question)}</summary>
              <p>
                <Write mode="prose" text={q.answer ? tie(q.answer) : "Odpoveď doplníme."} />
              </p>
              {ANSWER_LINKS[q.question] && (
                <a className="link faq__link" href={ANSWER_LINKS[q.question].href}>
                  {ANSWER_LINKS[q.question].label}
                </a>
              )}
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
