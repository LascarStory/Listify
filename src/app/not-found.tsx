import Link from "next/link";
import { useTranslations } from "next-intl";

import { Notice, primaryActionClass } from "@/ui/notice";

export default function NotFound() {
  const t = useTranslations("NotFound");
  return (
    <Notice
      title={t("title")}
      description={t("description")}
      action={
        <Link href="/" className={primaryActionClass}>
          {t("home")}
        </Link>
      }
    />
  );
}
