"use client";

import { useEffect, useState } from "react";

type Toast = { id: number; text: string };

const EVENT = "adm-toast";
let seq = 0;

/**
 * A short confirmation above the tab bar („Uložené“, „Priradené k Novákovci“) for an
 * action whose result isn't obvious on screen: a row that moved to another filter,
 * a save far down a long list. Polite to screen readers, never takes focus, gone
 * after a few seconds. Errors stay next to their field instead.
 */
export function toast(text: string) {
  window.dispatchEvent(new CustomEvent<Toast>(EVENT, { detail: { id: ++seq, text } }));
}

/** The one place toasts appear; rendered once by the admin shell. */
export function Toaster() {
  const [current, setCurrent] = useState<Toast | null>(null);
  useEffect(() => {
    const on = (e: Event) => setCurrent((e as CustomEvent<Toast>).detail);
    window.addEventListener(EVENT, on);
    return () => window.removeEventListener(EVENT, on);
  }, []);
  useEffect(() => {
    if (!current) return;
    const t = setTimeout(() => setCurrent(null), 3500);
    return () => clearTimeout(t);
  }, [current]);
  return (
    // A real (empty) box: WebKit drops `display: contents` elements from the accessibility tree.
    <div role="status" aria-live="polite">
      {current && (
        // Keyed, so a second toast replays the entrance instead of silently swapping text.
        <p key={current.id} className="adm-toast">
          {current.text}
        </p>
      )}
    </div>
  );
}
