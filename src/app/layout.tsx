import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Calendario Circolari – I.T.T.S. Belluzzi da Vinci",
  description: "Calendario delle circolari e degli impegni dell'I.T.T.S. Belluzzi da Vinci",
  manifest: "/circolari/manifest.webmanifest",
  icons: { icon: "/circolari/icon-192.png", apple: "/circolari/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: "Circolari", statusBarStyle: "default" },
};
export const viewport: Viewport = { themeColor: "#1f4fd8", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (<html lang="it" suppressHydrationWarning><body>{children}</body></html>);
}
