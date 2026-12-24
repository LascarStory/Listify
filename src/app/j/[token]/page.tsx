import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { resolveActor } from "@/server/actor";
import { currentUser } from "@/server/auth";
import { findInvitation } from "@/server/trips";
import { SiteHeader } from "@/ui/site-header";

import { JoinForm } from "./join-form";

// An invite link is a secret. Keep it out of search engines and link previews.
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function JoinPage({ params }: PageProps<"/j/[token]">) {
  const { token } = await params;
  const invitation = await findInvitation(token);
  if (!invitation) notFound();
  if (await resolveActor(invitation.id)) redirect(`/t/${invitation.id}`);

  const [t, user] = await Promise.all([getTranslations("Join"), currentUser()]);
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-md flex-1 px-5 py-10">
        <h1 className="text-3xl font-extrabold tracking-tight">
          {t("title", { trip: invitation.name })}
        </h1>
        <p className="mt-2 leading-relaxed text-ink-muted">{t("intro")}</p>
        <JoinForm token={token} suggestedName={user?.name ?? ""} />
      </main>
    </>
  );
}
