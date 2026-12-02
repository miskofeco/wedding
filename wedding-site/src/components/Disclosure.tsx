"use client";

import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";

/**
 * A native <details> that also closes on Escape (focus back to its summary) and on a press outside it,
 * and brings its last item into view when the guest opens it near the fold: once the open animation has run (so
 * the content has its height), a short smooth scroll under `html.mo`, an instant one without motion (reduced
 * motion, ?static), like every other motion gate. Without JavaScript it stays a plain <details>.
 */
export function Disclosure({ className, style, children }: { className?: string; style?: CSSProperties; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const close = (refocus: boolean) => {
      el.open = false;
      if (refocus) el.querySelector("summary")?.focus();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && el.open) close(el.contains(document.activeElement));
    };
    const onDown = (e: PointerEvent) => {
      if (el.open && !el.contains(e.target as Node)) close(false);
    };
    const onToggle = () => {
      if (!el.open) return;
      const motion = document.documentElement.classList.contains("mo");
      const reveal = () => {
        if (el.open) el.lastElementChild?.lastElementChild?.scrollIntoView({ block: "nearest", behavior: motion ? "smooth" : "instant" });
      };
      // the height opens with a transition on ::details-content; measure only once it is done
      Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)).then(reveal, reveal);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    el.addEventListener("toggle", onToggle);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
      el.removeEventListener("toggle", onToggle);
    };
  }, []);

  return (
    <details ref={ref} className={className} style={style}>
      {children}
    </details>
  );
}
