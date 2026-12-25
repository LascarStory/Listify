import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { cache } from "react";

import { resolveActor } from "@/server/actor";
import { loadSnapshot } from "@/server/snapshot";
import { isTabId } from "@/trip-ui/tab-ids";
import { TripApp } from "@/trip-ui/trip-app";
import { Notice, primaryActionClass } from "@/ui/notice";

const loadTrip = cache(async (tripId: string) => {
  const actor = await resolveActor(tripId);
  return { actor, snapshot: actor && (await loadSnapshot(tripId, actor)) };
});

export async function generateMetadata({ params }: PageProps<"/t/[tripId]">): Promise<Metadata> {
  const { snapshot } = await loadTrip((await params).tripId);
  return { title: snapshot?.trip.name, robots: { index: false, follow: false } };
}

export default async function TripPage({ params, searchParams }: PageProps<"/t/[tripId]">) {
  const [{ tripId }, { tab }] = await Promise.all([params, searchParams]);
  const { actor, snapshot } = await loadTrip(tripId);

  if (!actor) {
    const [t, auth] = await Promise.all([getTranslations("NoAccess"), getTranslations("Auth")]);
    return (
      <Notice
        title={t("title")}
        description={t("description")}
        action={
          <Link
            href={{ pathname: "/login", query: { next: `/t/${tripId}` } }}
            className={primaryActionClass}
          >
            {auth("login")}
          </Link>
        }
      />
    );
  }

  if (!snapshot) notFound();
  return <TripApp initial={snapshot} initialTab={isTabId(tab) ? tab : "checklist"} />;
}
