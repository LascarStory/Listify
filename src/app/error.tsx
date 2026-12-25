"use client";

import { useTranslations } from "next-intl";

import { Notice, primaryActionClass } from "@/ui/notice";

export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  const t = useTranslations("Error");
  return (
    <Notice
      title={t("title")}
      description={t("description")}
      action={
        <button type="button" onClick={() => retry()} className={primaryActionClass}>
          {t("retry")}
        </button>
      }
    />
  );
}
