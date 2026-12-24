import "./globals.css";

import type { Metadata, Viewport } from "next";
import { connection } from "next/server";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";

import { OfflineSupport } from "@/ui/offline-support";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Meta");
  return { title: t("title"), description: t("description") };
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#e6f0ee" },
    { media: "(prefers-color-scheme: dark)", color: "#0c1f20" },
  ],
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // The CSP nonce only reaches pages rendered per request.
  await connection();

  return (
    <html lang={await getLocale()}>
      <body className="flex min-h-dvh flex-col font-sans antialiased">
        <NextIntlClientProvider>{children}</NextIntlClientProvider>
        <OfflineSupport />
      </body>
    </html>
  );
}
