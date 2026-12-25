/** Trip dates are calendar days written as "2027-01-03". They have no time zone. */
const DAY_MS = 86_400_000;

const toUtc = (day: string) => Date.parse(`${day}T00:00:00Z`);

/** Longer trips list only the days that have something planned. */
export const MAX_LISTED_DAYS = 31;

/** Every day from start to end, or none when the range is open or too long to list. */
export function daysBetween(start: string | null, end: string | null): string[] {
  if (!start || !end || end < start) return [];
  const count = Math.round((toUtc(end) - toUtc(start)) / DAY_MS) + 1;
  if (count > MAX_LISTED_DAYS) return [];
  return Array.from({ length: count }, (_, index) =>
    new Date(toUtc(start) + index * DAY_MS).toISOString().slice(0, 10),
  );
}

/** 1 for the first day of the trip. Null for a day outside it. */
export function dayNumber(
  day: string,
  trip: { startDate: string | null; endDate: string | null },
): number | null {
  if (!trip.startDate || day < trip.startDate) return null;
  if (trip.endDate && day > trip.endDate) return null;
  return Math.round((toUtc(day) - toUtc(trip.startDate)) / DAY_MS) + 1;
}

/** The calendar day it is now, where the person is. */
export function localDay(now: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
