import type { Metadata } from "next";

// The stats page is for the site owner only: keep it out of search engines. It has its own
// manifest and a black icon, so it can be added to the home screen as a separate app
// ("Been There 后台") next to the student app.
export const metadata: Metadata = {
  title: "Been There 后台",
  robots: { index: false, follow: false },
  manifest: "/admin.webmanifest",
  icons: {
    icon: "/admin-icon-192.png",
    apple: "/admin-apple-touch-icon.png",
  },
  appleWebApp: {
    capable: true,
    title: "Been There 后台",
    statusBarStyle: "default",
  },
};

export default function StatsLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
