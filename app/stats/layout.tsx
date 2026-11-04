import type { Metadata } from "next";

// The stats page is for the site owner only: keep it out of search engines.
export const metadata: Metadata = {
  title: "EuroTour · 数据",
  robots: { index: false, follow: false },
};

export default function StatsLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
