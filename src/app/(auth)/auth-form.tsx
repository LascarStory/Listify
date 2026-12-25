"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useActionState } from "react";

import { signInAction, signUpAction } from "@/app/actions";
import { Field, FieldError } from "@/ui/field";
import { PasswordField } from "@/ui/password-field";
import { SubmitButton } from "@/ui/submit-button";

type Props = {
  mode: "login" | "signup";
  next: string | undefined;
  /** False when the server no longer accepts new accounts. */
  signupOpen?: boolean;
};

export function AuthForm({ mode, next, signupOpen = true }: Props) {
  const t = useTranslations("Auth");
  const signup = mode === "signup";
  const [state, action] = useActionState(signup ? signUpAction : signInAction, { error: null });
  const query = next ? { next } : undefined;

  return (
    <main className="mx-auto w-full max-w-md flex-1 px-5 py-10">
      <h1 className="text-3xl font-extrabold tracking-tight">
        {t(signup ? "signupTitle" : "loginTitle")}
      </h1>
      {signup && <p className="mt-2 leading-relaxed text-ink-muted">{t("signupIntro")}</p>}

      <form action={action} className="mt-8 space-y-4">
        {next && <input type="hidden" name="next" value={next} />}
        {signup && (
          <Field
            label={t("name")}
            name="name"
            autoComplete="nickname"
            maxLength={20}
            required
            hint={t("nameHint")}
            defaultValue={state.values?.name}
          />
        )}
        <Field
          label={t("email")}
          name="email"
          type="email"
          autoComplete="email"
          required
          defaultValue={state.values?.email}
        />
        <PasswordField
          label={t("password")}
          name="password"
          autoComplete={signup ? "new-password" : "current-password"}
          minLength={signup ? 10 : undefined}
          required
          hint={signup ? t("passwordHint") : undefined}
        />
        {state.error && <FieldError>{t(`errors.${state.error}`)}</FieldError>}
        <SubmitButton className="w-full">{t(signup ? "signup" : "login")}</SubmitButton>
      </form>

      {(signup || signupOpen) && (
        <p className="mt-6">
          <Link
            href={{ pathname: signup ? "/login" : "/signup", query }}
            className="inline-flex min-h-11 items-center font-semibold text-accent underline"
          >
            {t(signup ? "toLogin" : "toSignup")}
          </Link>
        </p>
      )}
      {!signup && (
        <details className="mt-2 text-ink-muted">
          <summary className="flex min-h-11 cursor-pointer items-center">{t("forgot")}</summary>
          <p className="leading-relaxed">{t("forgotHelp")}</p>
        </details>
      )}
    </main>
  );
}
