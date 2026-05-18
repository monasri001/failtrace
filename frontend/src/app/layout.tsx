import type { Metadata } from "next";
import AppNav from "@/components/AppNav";
import ClientProviders from "@/components/ClientProviders";
import "./globals.css";

export const metadata: Metadata = {
  title: "FailTrace",
  description: "Webhook reliability and replay decision engine.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full bg-[#0a0a0a] text-white">
        <ClientProviders>
          <AppNav />
          <main className="mx-auto max-w-7xl px-5 py-6">{children}</main>
        </ClientProviders>
      </body>
    </html>
  );
}
