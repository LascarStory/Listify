"use client";

import { useTranslations } from "next-intl";
import { useActionState, useId } from "react";

import { CURRENCIES } from "@/domain/money";
import { Field, FieldError, inputClass } from "@/ui/field";
import { SubmitButton } from "@/ui/submit-button";

import { createTripAction } from "./actions";

export function NewTripForm() {
  const t = useTranslations("Trips");
  const [state, action] = useActionState(createTripAction, { error: null });
  const currencyId = useId();

  return (
    <form action={action} className="space-y-4 rounded-2xl bg-surface p-6">
      <Field
        label={t("name")}
        name="name"
        maxLength={80}
        required
        placeholder={t("namePlaceholder")}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("startDate")} suffix={t("optional")} name="startDate" type="date" />
        <Field label={t("endDate")} suffix={t("optional")} name="endDate" type="date" />
      </div>
      <div>
        <label htmlFor={currencyId} className="mb-1 block text-sm font-semibold">
          {t("currency")}
        </label>
        <select
          id={currencyId}
          name="currency"
          defaultValue="KRW"
          className={inputClass}
          aria-describedby={`${currencyId}-hint`}
        >
          {CURRENCIES.map((currency) => (
            <option key={currency}>{currency}</option>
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
