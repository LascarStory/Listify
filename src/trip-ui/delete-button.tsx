"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { Button } from "@/ui/button";

import { ConfirmDialog } from "./confirm-dialog";

/** The delete button of an edit form. Deleting cannot be undone, so it asks first. */
export function DeleteButton({
  title,
  body,
  onDelete,
}: {
  title: string;
  body: string;
  onDelete: () => void;
}) {
  const t = useTranslations("Common");
  const [asking, setAsking] = useState(false);
  return (
    <>
      <Button variant="danger" className="mr-auto" onClick={() => setAsking(true)}>
        {t("delete")}
      </Button>
      <ConfirmDialog
        open={asking}
        title={title}
        body={body}
        confirmLabel={t("delete")}
        onConfirm={onDelete}
        onClose={() => setAsking(false)}
      />
    </>
  );
}
