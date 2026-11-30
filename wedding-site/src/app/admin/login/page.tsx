import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { adminConfigured, isAdmin, MIN_PASSWORD } from "@/lib/auth";
import { site } from "@/content";
import { LoginForm } from "@/components/admin/LoginForm";
import { Notice } from "@/components/admin/PageHead";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata: Metadata = { title: `Prihlásenie · ${site.couple.mark}` };

export default async function LoginPage() {
  if (await isAdmin()) redirect("/admin");
  return (
    <main id="obsah" className="adm-login grid min-h-svh place-items-center bg-sidebar p-4">
      <Card className="w-full max-w-sm gap-5 py-7 [--card-spacing:--spacing(7)]">
        <CardHeader className="gap-2">
          <p className="font-heading text-3xl leading-none font-semibold tracking-tight">{site.couple.mark}</p>
          <CardTitle>
            <h1 className="text-base font-semibold">Svadobná administrácia</h1>
          </CardTitle>
          <CardDescription>Odpovede hostí, zoznam pozvaných a obsah webu.</CardDescription>
        </CardHeader>
        <CardContent>
          {adminConfigured() ? (
            <LoginForm />
          ) : (
            <Notice>
              Prihlásenie ešte nie je nastavené. Doplňte premenné <code className="rounded-sm bg-card/60 px-1 font-mono">ADMIN_PASSWORD</code> (aspoň{" "}
              {MIN_PASSWORD} znakov) a <code className="rounded-sm bg-card/60 px-1 font-mono">ADMIN_SESSION_SECRET</code> (aspoň 32 znakov) a stránku
              obnovte.
            </Notice>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
