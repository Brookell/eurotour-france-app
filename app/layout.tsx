import type { Metadata, Viewport } from "next";
import "./fonts/fonts.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "Been There",
  description: "Exchange students share their favourite places and weekend trips across Europe.",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
    apple: "/apple-touch-icon.png",
  },
  // "Add to Home Screen" on iPhone opens Been There full screen, without Safari's bars.
  appleWebApp: {
    capable: true,
    title: "Been There",
    statusBarStyle: "default",
  },
  // Older iPhones only know the Apple-prefixed name for "open full screen".
  other: { "apple-mobile-web-app-capable": "yes" },
};

// Behave like an app on phones: no pinch or double-tap zoom.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: "#ecebe8",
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
