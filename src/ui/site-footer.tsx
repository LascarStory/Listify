import Link from "next/link";
import { useTranslations } from "next-intl";

import { InstallButton } from "./install-button";
import { LanguageSelect } from "./language-select";

export function SiteFooter() {
  const t = useTranslations("Common");
  return (
    <footer className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-6 text-sm text-ink-muted sm:px-8">
      <Link href="/privacy" className="inline-flex min-h-11 items-center hover:underline">
        {t("privacy")}
      </Link>
      <InstallButton variant="quiet" />
      <LanguageSelect className="min-h-11 rounded-xl border border-line bg-canvas px-3 text-ink" />
    </footer>
  );
}
