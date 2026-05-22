import type { Metadata } from "next";
import "./globals.css";
import { PrototypeBar } from "@/components/PrototypeBar";

export const metadata: Metadata = {
  title: "Logistics pricing prototype",
  description: "Pricing, wallet, Stripe, Connect, invoices",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen">
        <PrototypeBar />
        <main className="mx-auto max-w-5xl px-4 py-8">{children}</main>
      </body>
    </html>
  );
}
