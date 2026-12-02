"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Back in the app after this long: the lists may be stale, fetch them again. */
const STALE_AFTER_MS = 60_000;

/**
 * What a home-screen app needs and a browser tab gets for free. Renders nothing.
 *
 * - Fresh data on return: an installed app has no reload button or pull-to-refresh,
 *   and iOS keeps it suspended for hours, so coming back after a minute refreshes
 *   the server components (badges, counts, lists) without losing scroll or open forms.
 * - The keyboard: iOS keeps the layout viewport when the keyboard opens, so fixed
 *   bars and sheets would sit behind it. `--adm-kb` on <html> is the keyboard's
 *   height (sheets lift by it) and `data-kb` hides the tab bar while it's open.
 */
export function AdminChrome() {
  const router = useRouter();

  useEffect(() => {
    let hiddenAt = 0;
    const onVisibility = () => {
      if (document.visibilityState === "hidden") hiddenAt = Date.now();
      else if (hiddenAt && Date.now() - hiddenAt > STALE_AFTER_MS) router.refresh();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [router]);

  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const root = document.documentElement;
    let frame = 0;
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const kb = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
        // A pinch-zoom shrinks the visual viewport too, but the keyboard never changes its
        // scale; and under 80px it's the browser's own chrome, not a keyboard.
        if (vv.scale < 1.01 && kb > 80) {
          root.style.setProperty("--adm-kb", `${kb}px`);
          root.dataset.kb = "";
        } else {
          root.style.removeProperty("--adm-kb");
          delete root.dataset.kb;
        }
      });
    };
    vv.addEventListener("resize", measure);
    vv.addEventListener("scroll", measure);
    return () => {
      cancelAnimationFrame(frame);
      vv.removeEventListener("resize", measure);
      vv.removeEventListener("scroll", measure);
      root.style.removeProperty("--adm-kb");
      delete root.dataset.kb;
    };
  }, []);

  return null;
}
