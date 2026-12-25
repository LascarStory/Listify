import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { SiteHeader } from "@/ui/site-header";

import { ResetForm } from "./reset-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Auth");
  return { title: t("resetTitle"), robots: { index: false, follow: false } };
}

export default async function ResetPage({ params }: PageProps<"/reset/[token]">) {
  const [{ token }, t] = await Promise.all([params, getTranslations("Auth")]);
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-md flex-1 px-5 py-10">
        <h1 className="mb-8 text-3xl font-extrabold tracking-tight">{t("resetTitle")}</h1>
        <ResetForm token={token} />
      </main>
    </>
  );
}
