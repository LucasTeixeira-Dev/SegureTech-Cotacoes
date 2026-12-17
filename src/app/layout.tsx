import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "SegureTech Cotações",
    template: "%s · SegureTech",
  },
  description: "Cotação de proteção veicular com clareza: do cliente à proposta em minutos.",
};

export const viewport: Viewport = {
  themeColor: "#17375e",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className="h-full antialiased">
      <body className="min-h-full">{children}</body>
    </html>
  );
}
