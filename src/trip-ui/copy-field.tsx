"use client";

import { useTranslations } from "next-intl";
import { useId, useRef, useState } from "react";

import { Button } from "@/ui/button";
import { inputClass } from "@/ui/field";

/** A read-only value with a copy button, for links people pass around. */
export function CopyField({ label, value }: { label: string; value: string }) {
  const t = useTranslations("Common");
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    input.current?.select();
    try {
      // Only available on HTTPS and localhost. Elsewhere the text stays selected to copy by hand.
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-semibold">
        {label}
      </label>
      <div className="flex gap-2">
        <input
          ref={input}
          id={id}
          readOnly
          value={value}
          onFocus={(event) => event.target.select()}
          className={inputClass}
        />
        <Button variant="secondary" onClick={copy} className="shrink-0">
          <span aria-live="polite">{copied ? t("copied") : t("copy")}</span>
        </Button>
      </div>
    </div>
  );
}
