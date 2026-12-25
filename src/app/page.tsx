import Link from "next/link";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";

import { CURRENCIES } from "@/domain/money";
import { listGuestTrips } from "@/server/actor";
import { currentUser, type SessionUser } from "@/server/auth";
import { env } from "@/server/env";
import { listTrips } from "@/server/trips";
import { buttonClass } from "@/ui/button";
import { SiteFooter } from "@/ui/site-footer";
import { SiteHeader } from "@/ui/site-header";
import { TripExample } from "@/ui/trip-example";

import { OpenLinkForm } from "./open-link-form";
import { NewTripForm } from "./new-trip-form";

export default async function HomePage() {
  const user = await currentUser();
  return user ? <Dashboard user={user} /> : <Landing />;
}

type TripSummary = Awaited<ReturnType<typeof listGuestTrips>>[number];

async function TripList({ trips }: { trips: readonly TripSummary[] }) {
  const [t, format] = await Promise.all([getTranslations("Trips"), getFormatter()]);
  return (
    <ul className="mt-4 space-y-2">
      {trips.map((trip) => (
        <li key={trip.id}>
          <Link
            href={`/t/${trip.id}`}
            className="block rounded-2xl bg-surface px-6 py-4 transition-colors hover:bg-line/60"
          >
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
  );
}

async function Landing() {
  const [t, trips] = await Promise.all([getTranslations("Home"), listGuestTrips()]);
  const signupOpen = env().SIGNUP === "open";
  return (
    <>
      <SiteHeader>
        <Link href="/login" className={buttonClass("quiet")}>
          {t("login")}
        </Link>
      </SiteHeader>
      <main className="mx-auto w-full max-w-5xl flex-1 px-5 pb-16 sm:px-8">
        <OpenLinkForm />
        {trips.length > 0 && (
          <section className="mx-auto mb-14 max-w-2xl pt-4">
            <h2 className="text-2xl font-extrabold tracking-tight">{t("guestTrips")}</h2>
            <TripList trips={trips} />
          </section>
        )}
        <div className="grid items-center gap-12 pt-6 md:grid-cols-[1.15fr_1fr] md:py-16">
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
        </div>
        <section className="mt-20">
          <h2 className="text-2xl font-extrabold tracking-tight">{t("howTitle")}</h2>
          <ol className="mt-6 grid gap-8 md:grid-cols-3">
            {(["invite", "prepare", "settle"] as const).map((step, index) => (
              <li key={step} className="border-t-2 border-ink pt-4">
                <h3 className="text-lg font-bold">
                  {index + 1}. {t(`how.${step}.title`)}
                </h3>
                <p className="mt-2 leading-relaxed text-ink-muted">{t(`how.${step}.body`)}</p>
              </li>
            ))}
          </ol>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}

async function Dashboard({ user }: { user: SessionUser }) {
  const [t, account, owned, asGuest] = await Promise.all([
    getTranslations("Trips"),
    getTranslations("Account"),
    listTrips(user.id),
    listGuestTrips(),
  ]);
  const currencyNames = new Intl.DisplayNames(await getLocale(), { type: "currency" });
  // Trips joined on this browser before signing in are still theirs to open.
  const known = new Set(owned.map((trip) => trip.id));
  const trips = [...owned, ...asGuest.filter((trip) => !known.has(trip.id))];

  return (
    <>
      <SiteHeader>
        <Link href="/account" className={buttonClass("quiet")}>
          {user.name}
          <span className="sr-only">, {account("title")}</span>
        </Link>
      </SiteHeader>
      <main className="mx-auto w-full max-w-2xl flex-1 px-5 pt-4 pb-16 sm:px-8">
        <h1 className="text-3xl font-extrabold tracking-tight">{t("title")}</h1>
        {trips.length === 0 ? (
          <p className="mt-4 text-ink-muted">{t("empty")}</p>
        ) : (
          <TripList trips={trips} />
        )}

        <h2 className="mt-12 mb-4 text-xl font-bold">{t("newTitle")}</h2>
        <NewTripForm
          currencies={CURRENCIES.map((code) => ({ code, name: currencyNames.of(code) ?? code }))}
        />
      </main>
      <SiteFooter />
    </>
  );
}
