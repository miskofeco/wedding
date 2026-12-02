"use client";

import { useId, useState, type ReactNode } from "react";

/** Small „i“ button with a tooltip: opens on hover, focus or tap, closes on Escape or when focus leaves. */
export function InfoTip({ label, children }: { label: string; children: ReactNode }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  return (
    <span
      className="infotip"
      data-open={open || undefined}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") setOpen(false);
      }}
    >
      <button type="button" className="infotip__btn" aria-label={label} aria-describedby={id} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span aria-hidden="true">i</span>
      </button>
      <span className="infotip__bubble" role="tooltip" id={id}>
        {children}
      </span>
    </span>
  );
}
