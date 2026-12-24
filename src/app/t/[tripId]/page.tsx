import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { resolveActor } from "@/server/actor";
import { loadSnapshot } from "@/server/snapshot";
import { TripApp } from "@/trip-ui/trip-app";
import { Notice, primaryActionClass } from "@/ui/notice";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function TripPage({ params }: PageProps<"/t/[tripId]">) {
  const { tripId } = await params;
  const actor = await resolveActor(tripId);

  if (!actor) {
    const [t, common] = await Promise.all([
      getTranslations("NoAccess"),
      getTranslations("NotFound"),
    ]);
    return (
      <Notice
        title={t("title")}
        description={t("description")}
        action={
          <Link href="/" className={primaryActionClass}>
            {common("home")}
          </Link>
        }
      />
    );
  }

  const snapshot = await loadSnapshot(tripId, actor);
  if (!snapshot) notFound();
  return <TripApp initial={snapshot} />;
}
