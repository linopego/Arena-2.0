import type { Metadata } from "next";
import { Offline } from "@/lib/offline";
import "./globals.css";

export const metadata: Metadata = { title: "Regia Gelsi" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="it">
      <body className="bg-black font-sans text-neutral-100 antialiased">
        {children}
        <Offline />
      </body>
    </html>
  );
}
