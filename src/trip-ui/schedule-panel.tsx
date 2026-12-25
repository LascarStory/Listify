"use client";

import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useState } from "react";

import { dayNumber, daysBetween, localDay } from "@/domain/calendar";
import type { Plan } from "@/trip/snapshot";
import { Button } from "@/ui/button";
import { useHydrated } from "@/ui/use-hydrated";

import { useTrip } from "./context";
import { PencilIcon } from "./icons";
import { PlanDialog, type PlanTarget } from "./plan-dialog";

/** Kakao Map knows Korean addresses best; elsewhere it knows nothing. */
function mapUrl(place: string, inKorea: boolean) {
  const query = encodeURIComponent(place);
  return inKorea
    ? `https://map.kakao.com/link/search/${query}`
    : `https://www.google.com/maps/search/?api=1&query=${query}`;
}

export function SchedulePanel() {
  const t = useTranslations("Schedule");
  const format = useFormatter();
  const { view } = useTrip();
  const { startDate, endDate } = view.trip;
  const [target, setTarget] = useState<PlanTarget | null>(null);
  // Only the browser knows what day it is where the person is.
  const today = useHydrated() ? localDay(new Date()) : null;

  const byDay = new Map<string, Plan[]>(daysBetween(startDate, endDate).map((day) => [day, []]));
  for (const plan of view.plans) byDay.set(plan.date, [...(byDay.get(plan.date) ?? []), plan]);
  const days = [...byDay].sort(([a], [b]) => a.localeCompare(b));

  return (
    <>
      <div className="flex items-center justify-between gap-4">
        <p className={view.plans.length === 0 ? "text-ink-muted" : "font-semibold"}>
          {view.plans.length === 0 ? t("empty") : t("count", { count: view.plans.length })}
        </p>
        <Button className="shrink-0" onClick={() => setTarget({ plan: null, date: startDate })}>
          {t("add")}
        </Button>
      </div>

      {days.map(([day, plans]) => {
        const number = dayNumber(day, view.trip);
        const label = format.dateTime(new Date(day), {
          month: "long",
          day: "numeric",
          weekday: "short",
        });
        return (
          <section key={day} className="mt-6">
            <h2 id={`day-${day}`} className="mb-2 flex items-baseline gap-2">
              {number !== null && <span className="font-bold">{t("day", { number })}</span>}
              <span className="text-sm font-semibold text-ink-muted">{label}</span>
              {day === today && (
                <span className="text-sm font-semibold text-accent">{t("today")}</span>
              )}
            </h2>
            {plans.length === 0 ? (
              <button
                type="button"
                onClick={() => setTarget({ plan: null, date: day })}
                aria-describedby={`day-${day}`}
                className="min-h-12 w-full rounded-2xl border border-dashed border-ink-muted px-4 text-left text-ink-muted hover:bg-surface"
              >
                {t("addToDay")}
              </button>
            ) : (
              <ol className="divide-y divide-line rounded-2xl bg-surface">
                {[...plans]
                  .sort((a, b) => (a.time ?? "").localeCompare(b.time ?? ""))
                  .map((plan) => (
                    <PlanRow
                      key={plan.id}
                      plan={plan}
                      onEdit={() => setTarget({ plan, date: day })}
                    />
                  ))}
              </ol>
            )}
          </section>
        );
      })}

      <PlanDialog target={target} onClose={() => setTarget(null)} />
    </>
  );
}

function PlanRow({ plan, onEdit }: { plan: Plan; onEdit: () => void }) {
  const t = useTranslations("Schedule");
  const locale = useLocale();
  const { view } = useTrip();

  return (
    <li className="flex items-start gap-3 py-3 pr-1 pl-4">
      <span className="w-12 shrink-0 pt-2 font-semibold tabular-nums">
        {plan.time ?? <span className="text-sm font-normal text-ink-muted">{t("noTime")}</span>}
      </span>
      <div className="min-w-0 flex-1 pt-2">
        <p className="font-semibold">{plan.title}</p>
        {plan.place && (
          <a
            href={mapUrl(plan.place, locale === "ko" && view.trip.currency === "KRW")}
            target="_blank"
            rel="noreferrer"
            className="inline-block py-1 text-sm text-accent underline underline-offset-2"
          >
            {plan.place}
            <span className="sr-only"> ({t("openMap")})</span>
          </a>
        )}
        {plan.note && (
          <p className="text-sm leading-relaxed whitespace-pre-line text-ink-muted">{plan.note}</p>
        )}
      </div>
      <button
        type="button"
        onClick={onEdit}
        aria-label={t("edit", { title: plan.title })}
        className="grid size-11 shrink-0 place-items-center rounded-xl text-ink-muted hover:bg-canvas"
      >
        <PencilIcon />
      </button>
    </li>
  );
}
