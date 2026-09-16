import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "EuroTour France",
  description:
    "A student travel discovery app for museums, cafés, hidden streets, and weekend trips across France.",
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
