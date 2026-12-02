import Link from "next/link";
import { Page, PageHead } from "@/components/admin/PageHead";
import { Button } from "@/components/ui/button";

/** A missing admin page, inside the shell, so the tab bar still leads somewhere. */
export default function AdminNotFound() {
  return (
    <Page narrow className="max-w-xl">
      <PageHead title="Táto stránka tu nie je" sub="Odkaz je starý alebo nesprávny." />
      <div>
        <Button asChild>
          <Link href="/admin">Na prehľad</Link>
        </Button>
      </div>
    </Page>
  );
}
