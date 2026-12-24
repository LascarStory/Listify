import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { redeemRecoveryAction } from "@/app/actions";
import { findRecovery } from "@/server/trips";
import { Notice, primaryActionClass } from "@/ui/notice";
import { SiteHeader } from "@/ui/site-header";
import { SubmitButton } from "@/ui/submit-button";

export const metadata: Metadata = { robots: { index: false, follow: false } };

/**
 * Opening this page changes nothing, so link previews cannot use the link up.
 * The visitor has to press the button.
 */
export default async function RecoverPage({ params }: PageProps<"/r/[token]">) {
  const { token } = await params;
  const [t, found] = await Promise.all([getTranslations("Recover"), findRecovery(token)]);

  if (!found) {
    const common = await getTranslations("NotFound");
    return (
      <Notice
        title={t("invalidTitle")}
        description={t("invalid")}
        action={
          <Link href="/" className={primaryActionClass}>
            {common("home")}
          </Link>
        }
      />
    );
  }

  return (
    <>
      <SiteHeader />
      <Notice
        title={t("title", { trip: found.tripName })}
        description={t("intro", { nickname: found.nickname })}
        action={
          <form action={redeemRecoveryAction.bind(null, token)}>
            <SubmitButton className="min-h-12 px-6">
              {t("submit", { nickname: found.nickname })}
            </SubmitButton>
          </form>
        }
      />
    </>
  );
}
