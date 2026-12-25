import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { cache } from "react";

import { resolveActor } from "@/server/actor";
import { currentUser } from "@/server/auth";
import { findInvitation } from "@/server/trips";
import { SiteFooter } from "@/ui/site-footer";
import { SiteHeader } from "@/ui/site-header";
import { SOCIAL_IMAGE } from "@/ui/social-image";

import { JoinForm } from "./join-form";

const loadInvitation = cache(findInvitation);

/**
 * The preview a chat app shows for the link names the trip, so friends know what
 * they are opening. Whoever has the link can see that name anyway. Search
 * engines are kept out: the link is a secret.
 */
export async function generateMetadata({ params }: PageProps<"/j/[token]">): Promise<Metadata> {
  const [invitation, t] = await Promise.all([
    loadInvitation((await params).token),
    getTranslations("Join"),
  ]);
  const robots = { index: false, follow: false };
  if (!invitation) return { robots };
  const title = t("title", { trip: invitation.name });
  return { robots, title, openGraph: { title, description: t("preview"), images: [SOCIAL_IMAGE] } };
}

export default async function JoinPage({ params }: PageProps<"/j/[token]">) {
  const { token } = await params;
  const invitation = await loadInvitation(token);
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
        {!user && (
          <Link
            href={{ pathname: "/login", query: { next: `/j/${token}` } }}
            className="mt-6 inline-flex min-h-11 items-center font-semibold text-accent underline"
          >
            {t("haveAccount")}
          </Link>
        )}
      </main>
      <SiteFooter />
    </>
  );
}
