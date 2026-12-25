"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useActionState } from "react";

import { resetPasswordAction } from "@/app/actions";
import { FieldError } from "@/ui/field";
import { primaryActionClass } from "@/ui/notice";
import { PasswordField } from "@/ui/password-field";
import { SubmitButton } from "@/ui/submit-button";

export function ResetForm({ token }: { token: string }) {
  const t = useTranslations("Auth");
  const [state, action] = useActionState(resetPasswordAction.bind(null, token), { error: null });

  if (state.done) {
    return (
      <>
        <p role="status" className="mb-6 text-lg">
          {t("resetDone")}
        </p>
        <Link href="/login" className={primaryActionClass}>
          {t("login")}
        </Link>
      </>
    );
  }
  return (
    <form action={action} className="space-y-4">
      <PasswordField
        label={t("newPassword")}
        name="newPassword"
        autoComplete="new-password"
        minLength={10}
        required
        hint={t("passwordHint")}
      />
      {state.error && <FieldError>{t(`errors.${state.error}`)}</FieldError>}
      <SubmitButton className="w-full">{t("changePassword")}</SubmitButton>
    </form>
  );
}
