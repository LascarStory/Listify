import { describe, expect, it } from "vitest";

import en from "../../messages/en.json";
import ko from "../../messages/ko.json";
import { isLocale, localeFromHeader } from "./locales";

const keys = (value: unknown, prefix = ""): string[] =>
  typeof value === "object" && value !== null
    ? Object.entries(value).flatMap(([key, child]) => keys(child, `${prefix}${key}.`))
    : [prefix.slice(0, -1)];

const placeholders = (value: unknown): string[] =>
  typeof value === "object" && value !== null
    ? Object.values(value).flatMap(placeholders)
    : [
        [...String(value).matchAll(/\{(\w+)[},]/g)]
          .map((match) => match[1])
          .sort()
          .join(","),
      ];

describe("messages", () => {
  it("has the same keys in every language", () => {
    expect(keys(en)).toEqual(keys(ko));
  });

  it("uses the same placeholders in every language", () => {
    expect(placeholders(en)).toEqual(placeholders(ko));
  });
});

describe("message text", () => {
  // A straight apostrophe starts an escape in ICU messages: "'{name}'" prints "{name}".
  it.each([
    ["ko", ko],
    ["en", en],
  ])("has no straight apostrophes in %s", (_locale, messages) => {
    expect(JSON.stringify(messages)).not.toContain("'");
  });
});

describe("localeFromHeader", () => {
  it.each([
    ["en-US,en;q=0.9,ko;q=0.8", "en"],
    ["fr-FR,ko;q=0.5", "ko"],
    ["KO", "ko"],
    ["de", "en"],
    [null, "ko"],
  ] as const)("reads %j as %s", (header, locale) => {
    expect(localeFromHeader(header)).toBe(locale);
  });

  it("recognises supported locales only", () => {
    expect(isLocale("en")).toBe(true);
    expect(isLocale("fr")).toBe(false);
  });
});
