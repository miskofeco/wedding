import { site } from "@/content";
import { art } from "@/lib/art";
import { Drawing } from "../Drawing";
import { Names, Write } from "../Write";
import { delay } from "../delay";
import { SECTION } from "./ids";

const links = [
  { href: `/#${SECTION.programme}`, label: "Program" },
  { href: `/#${SECTION.places}`, label: "Miesta" },
  { href: `/#${SECTION.stay}`, label: "Ubytovanie" },
  { href: `/#${SECTION.faq}`, label: "Otázky" },
  { href: "/rsvp", label: "Potvrdiť účasť" },
];


/** The last page of the book: the garland stamps, the rest rises in one short chain. */
export function Closing() {
  const { couple } = site;
  return (
    // The page ends here, so the chain starts as soon as a fifth of the footer shows.
    <footer className="close" data-rv-group="" data-rv-margin="0px" data-rv-threshold="0.2">
      <Drawing className="corner" src={art("rose-corner", "white")} />
      <Drawing className="close__garland rv rv--ink" src={art("garland", "white")} />
      <p className="close__thanks rv rv--write" style={delay(300)}>
        <Write text="Tešíme sa na vás." />
      </p>
      {/* The names are signed, the ampersand last; the date is inked under the signature. */}
      <h2 className="close__names rv rv--write" style={delay(700)}>
        <Names first={couple.first} second={couple.second} />
      </h2>
      <p className="close__date rv rv--write" style={delay(1550)}>
        <Write text={`${site.dateLabel} · Skrabské · Zlatník`} mode="line" />
      </p>
      <ul className="close__links rv rv--brush" style={delay(2000)}>
        {links.map((l) => (
          <li key={l.href}>
            <a className="link" href={l.href}>
              {l.label}
            </a>
          </li>
        ))}
      </ul>
    </footer>
  );
}
