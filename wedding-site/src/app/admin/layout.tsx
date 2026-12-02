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
// viewportFit "cover" makes iOS report the safe areas (the home indicator, the
// landscape notch), which the top bar, tab bar, pages and sheets pad themselves by.
// The status bar stays "black" (opaque, content starts below it): WebKit treats
// "black-translucent" as deprecated and its full-screen mode is unstable on iOS 26–27.
export const viewport: Viewport = { themeColor: "#151412", viewportFit: "cover" };

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return children;
}
