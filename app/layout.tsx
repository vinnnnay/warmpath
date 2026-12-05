import type { Metadata } from "next";
import "./globals.css";
import { Nav } from "@/components/Nav";

export const metadata: Metadata = {
  title: "Warmpath — Receipts-First Cold Email for Indian Startups",
  description:
    "Match with verified Indian startup founders and draft cold emails where every sentence carries a factual receipt.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen flex flex-col bg-[#f5f7fa] text-[#141a24]">
        <Nav />
        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-8">
          {children}
        </main>
        <footer className="border-t border-[#dfe5ee] bg-white/70 py-4 text-xs text-[#4a5568]">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-wrap items-center justify-between gap-2">
            <span>
              Warmpath · Receipts-first outreach · CV & drafts stay in your browser (IndexedDB)
            </span>
            <span>
              Assignment safety active: real founders are never emailed
            </span>
          </div>
        </footer>
      </body>
    </html>
  );
}
