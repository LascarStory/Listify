import "./globals.css";

import type { Metadata, Viewport } from "next";
import { connection } from "next/server";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";

import { env } from "@/server/env";
import { SOCIAL_IMAGE } from "@/ui/social-image";
import { OfflineSupport } from "@/ui/offline-support";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Meta");
  const site = { title: t("title"), description: t("description") };
  return {
    metadataBase: new URL(env().APP_URL),
    title: { default: t("defaultTitle"), template: `%s · ${t("title")}` },
    description: site.description,
    applicationName: site.title,
    appleWebApp: { title: site.title, capable: true },
    openGraph: { siteName: site.title, type: "website", images: [SOCIAL_IMAGE], ...site },
    // Phone numbers and dates in people's own notes should not turn into links by themselves.
    formatDetection: { telephone: false, date: false, address: false },
  };
}

export const viewport: Viewport = {
  viewportFit: "cover",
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
