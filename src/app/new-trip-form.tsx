"use client";

import { useLocale, useTranslations } from "next-intl";
import { useActionState, useId } from "react";

import { Field, FieldError, inputClass } from "@/ui/field";
import { SubmitButton } from "@/ui/submit-button";

import { createTripAction } from "./actions";

export function NewTripForm({
  currencies,
}: {
  /** Named on the server: browsers do not all use the same names. */
  currencies: readonly { code: string; name: string }[];
}) {
  const t = useTranslations("Trips");
  const common = useTranslations("Common");
  const [state, action] = useActionState(createTripAction, { error: null });
  const currencyId = useId();
  const locale = useLocale();
  const currency = state.values?.currency ?? (locale === "ko" ? "KRW" : "USD");

  return (
    <form action={action} className="space-y-4 rounded-2xl bg-surface p-6">
      <Field
        label={t("name")}
        name="name"
        maxLength={80}
        required
        placeholder={t("namePlaceholder")}
        defaultValue={state.values?.name}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label={t("startDate")}
          suffix={common("optional")}
          name="startDate"
          type="date"
          defaultValue={state.values?.startDate}
        />
        <Field
          label={t("endDate")}
          suffix={common("optional")}
          name="endDate"
          type="date"
          defaultValue={state.values?.endDate}
        />
      </div>
      <div>
        <label htmlFor={currencyId} className="mb-1 block text-sm font-semibold">
          {t("currency")}
        </label>
        <select
          id={currencyId}
          name="currency"
          // A new key makes React apply the default again after it resets the form.
          key={currency}
          defaultValue={currency}
          className={inputClass}
          aria-describedby={`${currencyId}-hint`}
        >
          {currencies.map(({ code, name }) => (
            <option key={code} value={code}>{`${code} · ${name}`}</option>
          ))}
        </select>
        <p id={`${currencyId}-hint`} className="mt-1 text-sm text-ink-muted">
          {t("currencyHint")}
        </p>
      </div>
      {state.error && <FieldError>{t(`errors.${state.error}`)}</FieldError>}
      <SubmitButton>{t("create")}</SubmitButton>
    </form>
  );
}
