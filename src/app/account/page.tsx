import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { signOutAction } from "@/app/actions";
import { currentUser } from "@/server/auth";
import { listTrips } from "@/server/trips";
import { SiteFooter } from "@/ui/site-footer";
import { SiteHeader } from "@/ui/site-header";
import { SubmitButton } from "@/ui/submit-button";

import { ChangePasswordForm, DeleteAccount } from "./account-forms";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("Account"))("title") };
}

export default async function AccountPage({ searchParams }: PageProps<"/account">) {
  const user = await currentUser();
  if (!user) redirect("/login");
  const [t, auth, trips] = await Promise.all([
    getTranslations("Account"),
    getTranslations("Auth"),
    listTrips(user.id),
  ]);

  return (
    <>
      <SiteHeader>
        <form action={signOutAction}>
          <SubmitButton variant="quiet">{auth("logout")}</SubmitButton>
        </form>
      </SiteHeader>
      <main className="mx-auto w-full max-w-md flex-1 space-y-12 px-5 pt-4 pb-16">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight">{t("title")}</h1>
          <p className="mt-2 text-ink-muted">
            {user.name} · {user.email}
          </p>
        </div>
        <section>
          <h2 className="mb-4 text-xl font-bold">{auth("changePassword")}</h2>
          {(await searchParams).changed === "1" && (
            <p role="status" className="mb-4 font-semibold">
              {auth("passwordChanged")}
            </p>
          )}
          <ChangePasswordForm />
        </section>
        <section>
          <h2 className="mb-2 text-xl font-bold">{t("deleteTitle")}</h2>
          <DeleteAccount owned={trips.filter((trip) => trip.role === "owner").length} />
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
