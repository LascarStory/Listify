"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState, type FormEvent } from "react";

import { Button } from "@/ui/button";
import { Field } from "@/ui/field";
import { useStandalone } from "@/ui/install-prompt";

import { linkPath } from "./link-path";

/**
 * Lets someone paste a link into the installed app. On iPhones the app keeps its
 * own cookies and links open in Safari, so a guest has no other way in.
 */
export function OpenLinkForm() {
  const t = useTranslations("Install");
  const router = useRouter();
  const standalone = useStandalone();
  const [text, setText] = useState("");
  const [failed, setFailed] = useState(false);
  if (!standalone) return null;

  const open = (event: FormEvent) => {
    event.preventDefault();
    const path = linkPath(text, window.location.origin);
    setFailed(path === null);
    if (path) router.push(path);
  };

  return (
    <form onSubmit={open} className="mx-auto mb-10 max-w-2xl rounded-2xl bg-surface p-6">
      <Field
        label={t("openLink")}
        hint={t("openLinkHint")}
        error={failed ? t("openLinkInvalid") : null}
        value={text}
        onChange={(event) => setText(event.target.value)}
        inputMode="url"
        autoComplete="off"
        required
      />
      <Button type="submit" className="mt-4">
        {t("openLinkSubmit")}
      </Button>
    </form>
  );
}
