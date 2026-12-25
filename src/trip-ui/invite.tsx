"use client";

import { useTranslations } from "next-intl";

import { useHydrated } from "@/ui/use-hydrated";

import { useTrip } from "./context";
import { CopyField } from "./copy-field";

/** The invite link with its buttons. Only the owner has the token to show. */
export function InviteLink() {
  const t = useTranslations("Group");
  const { view } = useTrip();
  const origin = useHydrated() ? window.location.origin : "";
  return (
    <CopyField
      label={t("inviteLink")}
      value={`${origin}/j/${view.trip.shareToken}`}
      shareTitle={t("shareTitle", { trip: view.trip.name })}
    />
  );
}

/** Shown while the owner is alone: a shared trip needs somebody to share it with. */
export function InviteNudge() {
  const t = useTranslations("Group");
  return (
    <section className="mb-6 rounded-2xl bg-surface p-5">
      <h2 className="text-lg font-bold">{t("nudgeTitle")}</h2>
      <p className="mt-1 mb-3 text-ink-muted">{t("inviteIntro")}</p>
      <InviteLink />
    </section>
  );
}
