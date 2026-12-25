"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useId, useState, type FormEvent } from "react";

import { parseMarkdownChecklist, type ItemKind } from "@/domain/checklist";
import { LIMITS } from "@/trip/commands";
import { newId } from "@/trip/new-id";
import { Button } from "@/ui/button";
import { Dialog, DialogActions } from "@/ui/dialog";
import { Field, FieldError, inputClass } from "@/ui/field";

import { useTrip } from "./context";

type Candidate = { text: string; date: string | null; kind: ItemKind };
type Mode = "paste" | "ai";

export function BulkAddDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useTranslations("Checklist");
  return (
    <Dialog open={open} onClose={onClose} title={t("bulkTitle")}>
      <BulkAdd onClose={onClose} />
    </Dialog>
  );
}

function BulkAdd({ onClose }: { onClose: () => void }) {
  const t = useTranslations("Checklist");
  const common = useTranslations("Common");
  const format = useFormatter();
  const { view, dispatch } = useTrip();
  const pasteId = useId();

  const [mode, setMode] = useState<Mode>("paste");
  const [pasted, setPasted] = useState("");
  const [prompt, setPrompt] = useState("");
  const [drafted, setDrafted] = useState<Candidate[] | null>(null);
  const [draftState, setDraftState] = useState<"idle" | "working" | "failed" | "limited">("idle");
  const [skipped, setSkipped] = useState<ReadonlySet<number>>(new Set());

  const candidates: Candidate[] =
    mode === "paste"
      ? parseMarkdownChecklist(pasted).map((item) => ({ ...item, kind: "each" }))
      : (drafted ?? []);
  const chosen = candidates.filter((_, index) => !skipped.has(index));

  const switchMode = (next: Mode) => {
    setMode(next);
    setSkipped(new Set());
  };

  const draft = async (event: FormEvent) => {
    event.preventDefault();
    if (!prompt.trim()) return;
    setDraftState("working");
    setSkipped(new Set());
    try {
      const response = await fetch(`/api/trips/${view.trip.id}/draft`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt }),
      });
      if (!response.ok) {
        setDraftState(response.status === 429 ? "limited" : "failed");
        return;
      }
      setDrafted(((await response.json()) as { items: Candidate[] }).items);
      setDraftState("idle");
    } catch {
      setDraftState("failed");
    }
  };

  const addChosen = () => {
    for (let start = 0; start < chosen.length; start += LIMITS.itemsPerCommand) {
      dispatch({
        type: "item.add",
        items: chosen
          .slice(start, start + LIMITS.itemsPerCommand)
          .map((item) => ({ ...item, id: newId() })),
      });
    }
    onClose();
  };

  const showPreview = mode === "paste" ? pasted.trim() !== "" : drafted !== null;

  return (
    <div className="space-y-4">
      {view.features.aiDraft && (
        <div className="grid grid-cols-2 gap-2">
          {(["paste", "ai"] as const).map((option) => (
            <Button
              key={option}
              variant="secondary"
              aria-pressed={mode === option}
              onClick={() => switchMode(option)}
              className="aria-pressed:border-2 aria-pressed:border-accent-solid"
            >
              {t(option === "paste" ? "pasteTab" : "aiTab")}
            </Button>
          ))}
        </div>
      )}

      {mode === "paste" ? (
        <div>
          <label htmlFor={pasteId} className="mb-1 block text-sm font-semibold">
            {t("pasteLabel")}
          </label>
          <textarea
            id={pasteId}
            value={pasted}
            onChange={(event) => setPasted(event.target.value)}
            rows={6}
            maxLength={20_000}
            aria-describedby={`${pasteId}-hint`}
            className={inputClass}
          />
          <p id={`${pasteId}-hint`} className="mt-1 text-sm text-ink-muted">
            {t("pasteHint")}
          </p>
        </div>
      ) : (
        <form onSubmit={draft} className="space-y-3">
          <Field
            label={t("aiLabel")}
            value={prompt}
            onChange={(event) => setPrompt(event.target.value)}
            maxLength={LIMITS.draftPrompt}
            placeholder={t("aiPlaceholder")}
            hint={t("aiNotice")}
            required
          />
          <Button type="submit" variant="secondary" disabled={draftState === "working"}>
            {t("aiSubmit")}
          </Button>
          <p role="status" className="text-sm text-ink-muted">
            {draftState === "working" ? t("aiWorking") : ""}
          </p>
          {draftState === "failed" && <FieldError>{t("aiFailed")}</FieldError>}
          {draftState === "limited" && <FieldError>{t("aiLimited")}</FieldError>}
        </form>
      )}

      {showPreview && (
        <fieldset>
          <legend className="mb-1 text-sm font-semibold">
            {candidates.length === 0
              ? t("previewEmpty")
              : t("preview", { count: candidates.length })}
          </legend>
          <ul className="max-h-64 divide-y divide-line overflow-y-auto">
            {candidates.map((item, index) => (
              <li key={index}>
                <label className="flex min-h-11 items-center gap-3 py-1">
                  <input
                    type="checkbox"
                    checked={!skipped.has(index)}
                    onChange={(event) => {
                      const next = new Set(skipped);
                      if (event.target.checked) next.delete(index);
                      else next.add(index);
                      setSkipped(next);
                    }}
                    className="size-5 shrink-0 accent-accent-solid"
                  />
                  <span className="flex-1">{item.text}</span>
                  <span className="shrink-0 text-sm text-ink-muted">
                    {[
                      item.date &&
                        format.dateTime(new Date(item.date), { month: "short", day: "numeric" }),
                      item.kind === "one" && t("kindOne"),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </fieldset>
      )}

      <DialogActions>
        <Button variant="secondary" onClick={onClose}>
          {common("cancel")}
        </Button>
        <Button disabled={chosen.length === 0} onClick={addChosen}>
          {t("addSelected", { count: chosen.length })}
        </Button>
      </DialogActions>
    </div>
  );
}
