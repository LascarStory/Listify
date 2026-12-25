"use client";

import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";

import type { Snapshot } from "@/trip/snapshot";
import type { TripState } from "@/trip/store";
import { Notice, primaryActionClass } from "@/ui/notice";
import { Tabs } from "@/ui/tabs";

import { ChecklistPanel } from "./checklist-panel";
import { TripProvider } from "./context";
import { ExpensesPanel } from "./expenses-panel";
import { GroupPanel } from "./group-panel";
import { TAB_ICONS } from "./icons";
import { SchedulePanel } from "./schedule-panel";
import { SettlePanel } from "./settle-panel";
import type { TabId } from "./tab-ids";
import { useTripStore } from "./use-trip-store";

export function TripApp({ initial, initialTab }: { initial: Snapshot; initialTab: TabId }) {
  const t = useTranslations("Trip");
  const common = useTranslations("Common");
  const notFound = useTranslations("NotFound");
  const auth = useTranslations("Auth");
  const format = useFormatter();
  const { state, store } = useTripStore(initial);
  const [tab, setTab] = useState<TabId>(initialTab);
  // Kept in the address so a reload, or a link to this screen, opens the same tab.
  const openTab = (next: TabId) => {
    setTab(next);
    window.scrollTo({ top: 0 });
    window.history.replaceState(null, "", `?tab=${next}`);
  };
  // Bound once so the context value stays stable between renders.
  const [dispatch] = useState(() => store.dispatch.bind(store));

  if (state.ended) {
    return (
      <Notice
        title={t(`ended.${state.ended}Title`)}
        description={t(`ended.${state.ended}`)}
        action={
          state.ended === "signed_out" ? (
            <Link
              href={{ pathname: "/login", query: { next: `/t/${initial.trip.id}` } }}
              className={primaryActionClass}
            >
              {auth("login")}
            </Link>
          ) : (
            <Link href="/" className={primaryActionClass}>
              {notFound("home")}
            </Link>
          )
        }
      />
    );
  }

  const { trip, members } = state.view;
  const memberCount = members.filter((member) => !member.removed).length;

  return (
    <TripProvider view={state.view} dispatch={dispatch}>
      <div className="mx-auto w-full max-w-2xl flex-1 px-5 pb-16 sm:px-8">
        <header className="pt-4 pb-5">
          <div className="flex min-h-11 items-center justify-between gap-4">
            <Link href="/" aria-label={common("home")} className="py-2 font-extrabold">
              Listify
            </Link>
            <SyncStatus state={state} />
          </div>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-balance">{trip.name}</h1>
          <p className="mt-1 text-ink-muted">
            {trip.startDate && trip.endDate && (
              <>
                {format.dateTimeRange(new Date(trip.startDate), new Date(trip.endDate), {
                  dateStyle: "medium",
                })}
                {" · "}
              </>
            )}
            {t("members", { count: memberCount })}
          </p>
        </header>

        {state.rejected && (
          <div
            role="alert"
            className="mb-4 flex items-center justify-between gap-4 rounded-xl border border-danger px-4 py-3"
          >
            <p className="font-semibold text-danger">{t(`rejected.${state.rejected.reason}`)}</p>
            <button
              type="button"
              onClick={() => store.dismissRejection()}
              className="min-h-11 shrink-0 px-2 font-semibold underline"
            >
              {common("close")}
            </button>
          </div>
        )}

        <main>
          <Tabs
            label={t("tabs.label")}
            active={tab}
            onChange={openTab}
            tabs={[
              { id: "checklist", panel: <ChecklistPanel /> },
              { id: "schedule", panel: <SchedulePanel /> },
              { id: "expenses", panel: <ExpensesPanel /> },
              { id: "settle", panel: <SettlePanel /> },
              { id: "group", panel: <GroupPanel /> },
            ].map((entry) => {
              const id = entry.id as TabId;
              return { ...entry, id, label: t(`tabs.${id}`), icon: TAB_ICONS[id] };
            })}
          />
        </main>
      </div>
    </TripProvider>
  );
}

function SyncStatus({ state }: { state: TripState }) {
  const t = useTranslations("Trip.sync");
  const message = !state.connected
    ? state.unsent > 0
      ? t("offline", { count: state.unsent })
      : t("offlineIdle")
    : state.unsent > 0
      ? t("saving")
      : t("saved");

  return (
    <p
      role="status"
      className={`text-sm ${state.connected ? "text-ink-muted" : "font-semibold text-danger"}`}
    >
      {message}
    </p>
  );
}
