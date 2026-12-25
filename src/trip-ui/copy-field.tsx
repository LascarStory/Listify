"use client";

import { useTranslations } from "next-intl";
import { useId } from "react";

import { Button } from "@/ui/button";
import { CopyButton } from "@/ui/copy-button";
import { inputClass } from "@/ui/field";
import { useHydrated } from "@/ui/use-hydrated";

/** A read-only link with a copy button and, where the device has one, its share sheet. */
export function CopyField({
  label,
  value,
  shareTitle,
}: {
  label: string;
  value: string;
  shareTitle: string;
}) {
  const t = useTranslations("Common");
  const id = useId();
  const canShare = useHydrated() && typeof navigator.share === "function";

  const share = () =>
    navigator.share({ title: shareTitle, url: value }).catch(() => {
      // Closing the share sheet without choosing anything also ends up here.
    });

  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-semibold">
        {label}
      </label>
      <div className="flex flex-wrap gap-2">
        <input
          id={id}
          readOnly
          value={value}
          onFocus={(event) => event.target.select()}
          className={`${inputClass} min-w-40 flex-1 basis-0`}
        />
        <CopyButton text={value} className="shrink-0">
          {t("copy")}
        </CopyButton>
        {canShare && (
          <Button onClick={share} className="shrink-0">
            {t("share")}
          </Button>
        )}
      </div>
    </div>
  );
}
