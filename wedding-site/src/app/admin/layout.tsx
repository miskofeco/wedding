// The admin has its own stylesheet; the guest pages never load it.
import type { Metadata, Viewport } from "next";
import { site } from "@/content";
import "@/styles/admin.css";

// Installable as a home-screen app from the login screen and every admin page. The
// manifest and icons live under /admin, so the admin project (ADMIN_ONLY) serves them.
export const metadata: Metadata = {
  manifest: "/admin/manifest.webmanifest",
  icons: { icon: "/icon.svg", apple: "/admin/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: site.couple.mark, statusBarStyle: "black" },
};

// The ink of the sidebar and the phone top bar (--sidebar), behind the status bar.
export const viewport: Viewport = { themeColor: "#151412" };

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return children;
}
