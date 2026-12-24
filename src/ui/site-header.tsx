import Link from "next/link";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

export function SiteHeader({ children }: { children?: ReactNode }) {
  const t = useTranslations("Common");
  return (
    <header className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
      <Link href="/" aria-label={t("home")} className="py-2 text-lg font-extrabold">
        Listify
      </Link>
      <div className="flex items-center gap-2">{children}</div>
    </header>
  );
}
