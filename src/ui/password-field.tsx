"use client";

import { useTranslations } from "next-intl";
import { useState, type ComponentProps } from "react";

import { Field } from "./field";

/** A password input that can show what was typed. */
export function PasswordField(props: Omit<ComponentProps<typeof Field>, "type" | "trailing">) {
  const t = useTranslations("Auth");
  const [shown, setShown] = useState(false);
  return (
    <Field
      {...props}
      type={shown ? "text" : "password"}
      trailing={
        <button
          type="button"
          aria-pressed={shown}
          aria-label={t("showSecret")}
          onClick={() => setShown(!shown)}
          className="absolute inset-y-0 right-0 min-w-11 rounded-xl px-3 text-sm font-semibold text-ink-muted"
        >
          {t(shown ? "hide" : "show")}
        </button>
      }
    />
  );
}
