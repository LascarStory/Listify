import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { SiteFooter } from "@/ui/site-footer";
import { SiteHeader } from "@/ui/site-header";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("Privacy"))("title") };
}

const SECTIONS = ["account", "guest", "trip", "browser", "ai", "erase"] as const;

export default async function PrivacyPage() {
  const t = await getTranslations("Privacy");
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-2xl flex-1 px-5 pt-4 pb-16 sm:px-8">
        <h1 className="text-3xl font-extrabold tracking-tight">{t("title")}</h1>
        <p className="mt-3 leading-relaxed text-ink-muted">{t("intro")}</p>
        {SECTIONS.map((section) => (
          <section key={section} className="mt-8">
            <h2 className="text-lg font-bold">{t(`${section}.title`)}</h2>
            <p className="mt-1 leading-relaxed">{t(`${section}.body`)}</p>
          </section>
        ))}
      </main>
      <SiteFooter />
    </>
  );
}
