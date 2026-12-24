import { useTranslations } from "next-intl";

import { TripExample } from "@/ui/trip-example";

export default function HomePage() {
  const t = useTranslations("Home");

  return (
    <>
      <header className="mx-auto w-full max-w-5xl px-5 py-6 text-lg font-extrabold sm:px-8">
        Listify
      </header>
      <main className="mx-auto grid w-full max-w-5xl flex-1 items-center gap-12 px-5 pt-6 pb-16 sm:px-8 md:grid-cols-[1.15fr_1fr]">
        <div>
          <h1 className="text-4xl leading-tight font-extrabold tracking-tight text-balance sm:text-5xl sm:leading-tight">
            {t("headline")}
          </h1>
          <p className="mt-5 max-w-md text-lg leading-relaxed text-pretty text-ink-muted">
            {t("intro")}
          </p>
          <p className="mt-8 font-semibold">{t("status")}</p>
        </div>
        <TripExample />
      </main>
    </>
  );
}
