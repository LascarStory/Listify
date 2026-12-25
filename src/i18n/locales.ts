export const LOCALES = ["ko", "en"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "ko";
export const LOCALE_COOKIE = "listify_locale";
export const LOCALE_NAMES: Record<Locale, string> = { ko: "한국어", en: "English" };

export const isLocale = (value: unknown): value is Locale => LOCALES.includes(value as Locale);

/** Picks the first supported language from an Accept-Language header. */
export function localeFromHeader(header: string | null): Locale {
  for (const part of (header ?? "").split(",")) {
    const language = part.split(";")[0]!.trim().slice(0, 2).toLowerCase();
    if (isLocale(language)) return language;
  }
  // Someone whose browser asks for neither language is more likely to read English.
  return header ? "en" : DEFAULT_LOCALE;
}
