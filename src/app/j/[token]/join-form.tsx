"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";

import { joinTripAction } from "@/app/actions";
import { Field } from "@/ui/field";
import { SubmitButton } from "@/ui/submit-button";

export function JoinForm({ token, suggestedName }: { token: string; suggestedName: string }) {
  const t = useTranslations("Join");
  const [state, action] = useActionState(joinTripAction.bind(null, token), { error: null });

  return (
    <form action={action} className="mt-8 space-y-4">
      <Field
        label={t("nickname")}
        name="nickname"
        defaultValue={state.values?.nickname ?? suggestedName}
        maxLength={20}
        required
        autoComplete="nickname"
        error={state.error ? t(`errors.${state.error}`) : null}
      />
      <SubmitButton className="w-full">{t("submit")}</SubmitButton>
    </form>
  );
}
