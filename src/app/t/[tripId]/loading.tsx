import { useTranslations } from "next-intl";

/** The outline of a trip while it loads, so the page does not jump when it arrives. */
export default function Loading() {
  const t = useTranslations("Common");
  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-5 pt-20 sm:px-8" aria-busy="true">
      <p role="status" className="sr-only">
        {t("loading")}
      </p>
      <div aria-hidden="true" className="motion-safe:animate-pulse">
        <div className="h-9 w-2/3 rounded-xl bg-line" />
        <div className="mt-3 h-5 w-1/2 rounded-lg bg-line" />
        <div className="mt-16 h-14 rounded-2xl bg-surface" />
        <div className="mt-6 h-64 rounded-2xl bg-surface" />
      </div>
    </main>
  );
}
