"use client";

import { useEffect, useState, useTransition } from "react";
import { unstable_rethrow } from "next/navigation";
import { syncSheet } from "@/app/admin/actions";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { plural } from "./format";
import { Icon } from "./Icon";

/** The Google Sheet's state in the sidebar, with a button that copies waiting rows now. `compact` is the phone top bar. */
export function SyncButton({ configured, pending, url, compact }: { configured: boolean; pending: number; url: string | null; compact?: boolean }) {
  const [busy, start] = useTransition();
  const [note, setNote] = useState<string | null>(null);
  // On phones the result shows as a toast above the tab bar for a few seconds.
  useEffect(() => {
    if (!compact || !note) return;
    const t = setTimeout(() => setNote(null), 4000);
    return () => clearTimeout(t);
  }, [compact, note]);
  const sync = () =>
    start(async () => {
      try {
        const r = await syncSheet();
        setNote(r.failed ? "Synchronizácia zlyhala, skúste neskôr" : r.left ? `${r.left} sa nepodarilo, skúste neskôr` : "Hotovo");
      } catch (err) {
        unstable_rethrow(err); // an expired sign-in still goes to the login page
        setNote("Spojenie zlyhalo, skúste to znova");
      }
    });
  const dot = <span aria-hidden="true" className={cn("inline-block size-2 shrink-0 rounded-full", pending ? "bg-sidebar-ring" : "bg-coming")} />;
  const stateText = <span className="sr-only">{pending ? `${pending} ${plural(pending, ["zmena čaká", "zmeny čakajú", "zmien čaká"])}` : "aktuálna"}</span>;

  if (!configured) {
    return compact ? null : (
      <p className="flex items-center gap-2 px-2 py-1.5 text-xs text-sidebar-foreground [&_svg]:size-4">
        <Icon name="sheet" />
        Tabuľka Google nie je pripojená
      </p>
    );
  }

  if (compact) {
    return (
      <>
        {pending > 0 && (
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="relative text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
            disabled={busy}
            onClick={sync}
            aria-label={`Synchronizovať tabuľku Google (${pending})`}
          >
            <Icon name="sync" className={busy ? "adm-spin" : undefined} />
            <span aria-hidden="true" className="absolute top-1 right-1 size-2 rounded-full bg-sidebar-ring" />
          </Button>
        )}
        {note && (
          <p role="status" className="adm-toast">
            {note}
          </p>
        )}
      </>
    );
  }

  return (
    <div className="flex flex-col gap-1.5 px-2 py-1.5 text-xs text-sidebar-foreground">
      <p className="flex items-center gap-2 [&_svg]:size-4">
        <Icon name="sheet" />
        {url ? (
          <a href={url} target="_blank" rel="noopener noreferrer" className="hover:text-sidebar-accent-foreground hover:underline">
            Tabuľka Google<span className="sr-only"> (otvorí sa v novom okne)</span>
          </a>
        ) : (
          <span>Tabuľka Google</span>
        )}
        {dot}
        {stateText}
      </p>
      {pending > 0 && (
        <Button type="button" size="sm" variant="sidebar" className="w-fit" disabled={busy} onClick={sync}>
          <Icon name="sync" data-icon="inline-start" className={busy ? "adm-spin" : undefined} />
          {busy ? "Synchronizujem…" : `Synchronizovať (${pending})`}
        </Button>
      )}
      {note && <p role="status">{note}</p>}
    </div>
  );
}
