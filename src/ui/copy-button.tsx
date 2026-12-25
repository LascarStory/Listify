"use client";

import { useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";

import { Button, type ButtonVariant } from "./button";
import { copyText } from "./copy-text";

export function CopyButton({
  text,
  children,
  variant = "secondary",
  className,
}: {
  text: string;
  children: ReactNode;
  variant?: ButtonVariant;
  className?: string;
}) {
  const t = useTranslations("Common");
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");

  const copy = async () => {
    setState((await copyText(text)) ? "copied" : "failed");
    window.setTimeout(() => setState("idle"), 2000);
  };

  return (
    <Button variant={variant} onClick={copy} className={className}>
      <span aria-live="polite">
        {state === "copied" ? t("copied") : state === "failed" ? t("copyFailed") : children}
      </span>
    </Button>
  );
}
