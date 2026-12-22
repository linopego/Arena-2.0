import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = { title: "Regia Gelsi" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="it">
      <body className="bg-black font-sans text-neutral-100 antialiased">{children}</body>
    </html>
  );
}
