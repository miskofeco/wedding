"use client";

import { useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Notice, Page, PageHead } from "@/components/admin/PageHead";
import { Icon } from "@/components/admin/Icon";
import { Button } from "@/components/ui/button";

/**
 * A page that broke while rendering, inside the admin shell: the tab bar stays, so the
 * installed app never ends on a dead screen (the guest site's error page would link
 * out of the app). Shows no details; the server log has them.
 */
export default function AdminError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const retry = () =>
    start(() => {
      router.refresh();
      reset();
    });
  return (
    <Page narrow className="max-w-xl">
      <PageHead title="Niečo sa pokazilo" sub="Stránka sa nenačítala celá. Údaje sú v poriadku, len ich teraz nevidno." />
      <Notice tone="info">Skúste to znova. Ak sa to opakuje, skontrolujte pripojenie alebo sa vráťte na prehľad.</Notice>
      <div className="flex flex-wrap gap-2">
        <Button type="button" onClick={retry} disabled={busy}>
          <Icon name="sync" data-icon="inline-start" className={busy ? "adm-spin" : undefined} />
          {busy ? "Načítavam…" : "Skúsiť znova"}
        </Button>
        <Button variant="secondary" asChild>
          <Link href="/admin">Na prehľad</Link>
        </Button>
      </div>
    </Page>
  );
}
