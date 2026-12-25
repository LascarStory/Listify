import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";

import { currentUser, type SessionUser } from "@/server/auth";
import { env } from "@/server/env";
import { listTrips } from "@/server/trips";
import { buttonClass } from "@/ui/button";
import { SiteHeader } from "@/ui/site-header";
import { SubmitButton } from "@/ui/submit-button";
import { TripExample } from "@/ui/trip-example";

import { signOutAction } from "./actions";
import { NewTripForm } from "./new-trip-form";

export default async function HomePage() {
  const user = await currentUser();
  return user ? <Dashboard user={user} /> : <Landing />;
}

async function Landing() {
  const t = await getTranslations("Home");
  const signupOpen = env().SIGNUP === "open";
  return (
    <>
      <SiteHeader>
        <Link href="/login" className={buttonClass("quiet")}>
          {t("login")}
        </Link>
      </SiteHeader>
      <main className="mx-auto grid w-full max-w-5xl flex-1 items-center gap-12 px-5 pt-6 pb-16 sm:px-8 md:grid-cols-[1.15fr_1fr]">
        <div>
          <h1 className="text-4xl leading-tight font-extrabold tracking-tight text-balance sm:text-5xl sm:leading-tight">
            {t("headline")}
          </h1>
          <p className="mt-5 max-w-md text-lg leading-relaxed text-pretty text-ink-muted">
            {t("intro")}
          </p>
          {signupOpen && (
            <Link href="/signup" className={buttonClass("primary", "mt-8 min-h-12 px-6")}>
              {t("start")}
            </Link>
          )}
        </div>
        <TripExample />
      </main>
    </>
  );
}

async function Dashboard({ user }: { user: SessionUser }) {
  const [t, auth, format, trips] = await Promise.all([
    getTranslations("Trips"),
    getTranslations("Auth"),
    getFormatter(),
    listTrips(user.id),
  ]);

  return (
    <>
      <SiteHeader>
        <span className="text-ink-muted">{user.name}</span>
        <form action={signOutAction}>
          <SubmitButton variant="quiet">{auth("logout")}</SubmitButton>
        </form>
      </SiteHeader>
      <main className="mx-auto w-full max-w-2xl flex-1 px-5 pt-4 pb-16 sm:px-8">
        <h1 className="text-3xl font-extrabold tracking-tight">{t("title")}</h1>
        {trips.length === 0 ? (
          <p className="mt-4 text-ink-muted">{t("empty")}</p>
        ) : (
          <ul className="mt-4 space-y-2">
            {trips.map((trip) => (
              <li key={trip.id}>
                <Link href={`/t/${trip.id}`} className="block rounded-2xl bg-surface px-6 py-4">
                  <span className="block text-lg font-bold">{trip.name}</span>
                  <span className="text-ink-muted">
                    {trip.startDate && trip.endDate
                      ? format.dateTimeRange(new Date(trip.startDate), new Date(trip.endDate), {
                          dateStyle: "medium",
                        })
                      : t("noDates")}
                    {" · "}
                    {t("summary", { members: trip.members })}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}

        <h2 className="mt-12 mb-4 text-xl font-bold">{t("newTitle")}</h2>
        <NewTripForm />
      </main>
    </>
  );
}
