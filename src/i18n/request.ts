import { cookies, headers } from "next/headers";
import { getRequestConfig } from "next-intl/server";

import en from "../../messages/en.json";
import ko from "../../messages/ko.json";
import { isLocale, LOCALE_COOKIE, localeFromHeader } from "./locales";

const MESSAGES = { ko, en };

/** The visitor's choice wins; otherwise we follow their browser's language. */
export default getRequestConfig(async () => {
  const chosen = (await cookies()).get(LOCALE_COOKIE)?.value;
  const locale = isLocale(chosen)
    ? chosen
    : localeFromHeader((await headers()).get("accept-language"));
  // Trip dates are calendar days, not moments, so they are formatted as UTC everywhere.
  return { locale, timeZone: "UTC", messages: MESSAGES[locale] };
});
