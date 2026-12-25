"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { Button, type ButtonVariant } from "./button";
import { Dialog, DialogActions } from "./dialog";
import { installHelp, useInstallPrompt, useStandalone, type InstallHelp } from "./install-prompt";
import { useHydrated } from "./use-hydrated";

/**
 * Installs Listify as an app: through the browser's dialog where there is one,
 * otherwise by explaining where the browser keeps it.
 */
export function InstallButton({ variant = "secondary" }: { variant?: ButtonVariant }) {
  const t = useTranslations("Install");
  const common = useTranslations("Common");
  const hydrated = useHydrated();
  const standalone = useStandalone();
  const prompt = useInstallPrompt();
  const [help, setHelp] = useState<InstallHelp | null>(null);

  if (!hydrated || standalone) return null;
  return (
    <>
      <Button variant={variant} onClick={prompt ?? (() => setHelp(installHelp()))}>
        {t("button")}
      </Button>
      <Dialog open={help !== null} onClose={() => setHelp(null)} title={t("title")}>
        {help === "ios" ? (
          <>
            <ol className="list-decimal space-y-2 pl-5 leading-relaxed">
              <li>{t("ios.share")}</li>
              <li>{t("ios.add")}</li>
              <li>{t("ios.open")}</li>
            </ol>
            <p className="mt-4 text-sm leading-relaxed text-ink-muted">{t("ios.guest")}</p>
          </>
        ) : (
          help && <p className="leading-relaxed">{t(help)}</p>
        )}
        <DialogActions>
          <Button variant="secondary" onClick={() => setHelp(null)}>
            {common("close")}
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
