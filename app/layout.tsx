import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "EuroTour",
  description: "Exchange students share their favourite places and weekend trips across Europe.",
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
