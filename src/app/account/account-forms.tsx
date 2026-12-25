"use client";

import { useTranslations } from "next-intl";
import { useActionState, useState } from "react";

import { changePasswordAction, deleteAccountAction } from "@/app/actions";
import { Button } from "@/ui/button";
import { Dialog, DialogActions } from "@/ui/dialog";
import { FieldError } from "@/ui/field";
import { PasswordField } from "@/ui/password-field";
import { SubmitButton } from "@/ui/submit-button";

export function ChangePasswordForm() {
  const t = useTranslations("Auth");
  const [state, action] = useActionState(changePasswordAction, { error: null });
  return (
    <form action={action} className="space-y-4">
      <PasswordField
        label={t("currentPassword")}
        name="currentPassword"
        autoComplete="current-password"
        required
      />
      <PasswordField
        label={t("newPassword")}
        name="newPassword"
        autoComplete="new-password"
        minLength={10}
        required
        hint={t("passwordHint")}
      />
      {state.error && <FieldError>{t(`errors.${state.error}`)}</FieldError>}
      <SubmitButton variant="secondary">{t("changePassword")}</SubmitButton>
    </form>
  );
}

export function DeleteAccount({ owned }: { owned: number }) {
  const t = useTranslations("Account");
  const common = useTranslations("Common");
  const auth = useTranslations("Auth");
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState(deleteAccountAction, { error: null });

  return (
    <>
      <p className="mb-4 leading-relaxed text-ink-muted">{t("deleteIntro", { count: owned })}</p>
      <Button variant="danger" onClick={() => setOpen(true)}>
        {t("delete")}
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} title={t("deleteConfirmTitle")}>
        <form action={action} className="space-y-4">
          <p className="leading-relaxed text-ink-muted">{t("deleteBody")}</p>
          <PasswordField
            label={auth("password")}
            name="password"
            autoComplete="current-password"
            required
          />
          {state.error && <FieldError>{auth(`errors.${state.error}`)}</FieldError>}
          <DialogActions>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              {common("cancel")}
            </Button>
            <SubmitButton variant="danger">{t("delete")}</SubmitButton>
          </DialogActions>
        </form>
      </Dialog>
    </>
  );
}
