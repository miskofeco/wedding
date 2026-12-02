"use client";

import { Fragment, useEffect, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { art } from "@/lib/art";
import { SECTION, type SectionId } from "./sections/ids";
import { Tint } from "./Tint";

const sections = [
  { id: SECTION.programme, label: "Program" },
  { id: SECTION.places, label: "Miesta" },
  { id: SECTION.palette, label: "Farby" },
  { id: SECTION.stay, label: "Ubytovanie" },
  { id: SECTION.faq, label: "Otázky" },
] as const satisfies readonly { id: SectionId; label: string }[];

type LinkId = (typeof sections)[number]["id"];

// The link each section underlines: sections without a link of their own keep it on the link before them, so the
// underline stays on from the programme to the end; the hero has none.
const underline: Record<SectionId, LinkId | null> = {
  [SECTION.intro]: null,
  [SECTION.programme]: SECTION.programme,
  [SECTION.places]: SECTION.places,
  [SECTION.requests]: SECTION.places,
  [SECTION.map]: SECTION.places,
  [SECTION.palette]: SECTION.palette,
  [SECTION.goldenHour]: SECTION.palette,
  [SECTION.stay]: SECTION.stay,
  [SECTION.faq]: SECTION.faq,
  [SECTION.rsvp]: SECTION.faq,
  [SECTION.photos]: SECTION.faq,
};

export function Nav({ mark }: { mark: string }) {
  const pathname = usePathname();
  const home = pathname === "/";
  const onRsvp = pathname === "/rsvp";
  const base = home ? "" : "/";
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState<LinkId | null>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const links = useRef<HTMLUListElement>(null);

  // Underline the section in the middle of the viewport.
  useEffect(() => {
    if (!home) return;
    const observer = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && setCurrent(underline[e.target.id as SectionId] ?? null)),
      { rootMargin: "-40% 0px -55% 0px" },
    );
    document.querySelectorAll("main section[id]").forEach((s) => observer.observe(s));
    return () => observer.disconnect();
  }, [home]);

  // The nav outlives the home page, so the underline shows only there.
  const active = home ? current : null;

  // One underline slides to the current section's link (motion.css draws it from these values).
  useEffect(() => {
    const ul = links.current;
    if (!ul) return;
    const place = () => {
      const a = active ? ul.querySelector<HTMLElement>(`a[href$="#${active}"]`) : null;
      if (!a) return ul.removeAttribute("data-bar");
      ul.style.setProperty("--bar-x", `${a.offsetLeft}px`);
      ul.style.setProperty("--bar-y", `${a.offsetTop + a.offsetHeight - 5}px`);
      ul.style.setProperty("--bar-w", String(a.offsetWidth));
      ul.setAttribute("data-bar", "");
    };
    place();
    const resize = new ResizeObserver(place);
    resize.observe(ul);
    return () => resize.disconnect();
  }, [active]);

  // Escape closes the menu and returns focus to its button; a press outside the panel closes it too.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        menuButton.current?.focus();
      }
    };
    const onDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (!menuButton.current?.contains(target) && !document.getElementById("menu-panel")?.contains(target)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  return (
    <>
      <nav className="nav" aria-label="Hlavná navigácia">
        <div className="wrap nav__inner">
          <a className="nav__mark" href={home ? `#${SECTION.intro}` : "/"}>
            {mark.split("&").map((part, i) => (
              <Fragment key={i}>
                {i > 0 && <span className="nav__amp">&amp;</span>}
                {part}
              </Fragment>
            ))}
          </a>
          <ul className="nav__links" ref={links}>
            {sections.map((s) => (
              <li key={s.id}>
                <a href={`${base}#${s.id}`} aria-current={active === s.id ? "true" : undefined}>
                  {s.label}
                </a>
              </li>
            ))}
          </ul>
          <Link className="btn nav__cta" href="/rsvp" aria-current={onRsvp ? "page" : undefined}>
            <Tint className="nav__seal" src={art("sealed-envelope", "black")} c="butter" c2="apricot" eager reveal={false} />
            Potvrdiť účasť
          </Link>
          <button
            ref={menuButton}
            type="button"
            className="btn nav__menu"
            aria-expanded={open}
            aria-controls="menu-panel"
            onClick={() => setOpen((o) => !o)}
          >
            {open ? "Zavrieť" : "Menu"}
          </button>
        </div>
      </nav>
      {/* Dims and blurs the page under the open menu; a tap on it closes the menu (the pointerdown handler above). */}
      <div className="menu-scrim" hidden={!open} aria-hidden="true" />
      <div className="menu-panel" id="menu-panel" hidden={!open}>
        {sections.map((s, i) => (
          <a key={s.id} href={`${base}#${s.id}`} style={{ "--i": i } as CSSProperties} onClick={() => setOpen(false)}>
            {s.label}
          </a>
        ))}
        <Link
          className="btn menu-panel__cta"
          href="/rsvp"
          aria-current={onRsvp ? "page" : undefined}
          style={{ "--i": sections.length } as CSSProperties}
          onClick={() => setOpen(false)}
        >
          <Tint className="menu-panel__seal" src={art("sealed-envelope", "black")} c="butter" c2="apricot" eager reveal={false} />
          Potvrdiť účasť
        </Link>
      </div>
    </>
  );
}
