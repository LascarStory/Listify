"use client";

import { useTranslations } from "next-intl";

import { Button } from "@/ui/button";
import { Dialog, DialogActions } from "@/ui/dialog";

/** Asks before something that removes data or access. */
export function ConfirmDialog({
  open,
  title,
  body,
  confirmLabel,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  body: string;
  confirmLabel: string;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const t = useTranslations("Common");
  return (
    <Dialog open={open} onClose={onClose} title={title}>
      <p className="leading-relaxed text-ink-muted">{body}</p>
      <DialogActions>
        <Button variant="secondary" onClick={onClose}>
          {t("cancel")}
        </Button>
        <Button
          variant="danger"
          onClick={() => {
            onConfirm();
            onClose();
          }}
        >
          {confirmLabel}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
