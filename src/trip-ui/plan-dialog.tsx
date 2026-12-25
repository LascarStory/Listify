"use client";

import { useTranslations } from "next-intl";
import { useId, useState, type FormEvent } from "react";

import { localDay } from "@/domain/calendar";
import { LIMITS } from "@/trip/commands";
import { newId } from "@/trip/new-id";
import type { Plan } from "@/trip/snapshot";
import { Button } from "@/ui/button";
import { Dialog, DialogActions } from "@/ui/dialog";
import { Field, inputClass } from "@/ui/field";

import { useTrip } from "./context";
import { DeleteButton } from "./delete-button";

/** What the dialog is open for: an existing plan, or a new one on some day. */
export type PlanTarget = { plan: Plan | null; date: string | null };

export function PlanDialog({
  target,
  onClose,
}: {
  target: PlanTarget | null;
  onClose: () => void;
}) {
  const t = useTranslations("Schedule");
  return (
    <Dialog
      open={target !== null}
      onClose={onClose}
      title={t(target?.plan ? "editTitle" : "addTitle")}
    >
      {target && <PlanForm target={target} onClose={onClose} />}
    </Dialog>
  );
}

function PlanForm({ target, onClose }: { target: PlanTarget; onClose: () => void }) {
  const t = useTranslations("Schedule");
  const common = useTranslations("Common");
  const { dispatch, allowed } = useTrip();
  const noteId = useId();
  const { plan } = target;

  const [title, setTitle] = useState(plan?.title ?? "");
  const [date, setDate] = useState(plan?.date ?? target.date ?? localDay(new Date()));
  const [time, setTime] = useState(plan?.time ?? "");
  const [place, setPlace] = useState(plan?.place ?? "");
  const [note, setNote] = useState(plan?.note ?? "");

  const save = (event: FormEvent) => {
    event.preventDefault();
    if (!title.trim() || !date) return;
    const fields = {
      title: title.trim(),
      date,
      time: time.slice(0, 5) || null,
      place: place.trim() || null,
      note: note.trim() || null,
    };
    dispatch(
      plan
        ? { type: "plan.update", planId: plan.id, ...fields }
        : { type: "plan.add", id: newId(), ...fields },
    );
    onClose();
  };

  return (
    <form onSubmit={save} className="space-y-4">
      <Field
        label={t("title")}
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        maxLength={LIMITS.planTitle}
        placeholder={t("titlePlaceholder")}
        required
      />
      <div className="grid grid-cols-1 gap-4 min-[360px]:grid-cols-2">
        <Field
          label={t("date")}
          type="date"
          value={date}
          onChange={(event) => setDate(event.target.value)}
          required
        />
        <Field
          label={t("time")}
          suffix={common("optional")}
          type="time"
          value={time}
          onChange={(event) => setTime(event.target.value)}
        />
      </div>
      <Field
        label={t("place")}
        suffix={common("optional")}
        value={place}
        onChange={(event) => setPlace(event.target.value)}
        maxLength={LIMITS.planPlace}
        placeholder={t("placePlaceholder")}
      />
      <div>
        <label htmlFor={noteId} className="mb-1 block text-sm font-semibold">
          {t("note")}
          <span className="font-normal text-ink-muted"> ({common("optional")})</span>
        </label>
        <textarea
          id={noteId}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          maxLength={LIMITS.planNote}
          rows={2}
          className={inputClass}
        />
      </div>
      <DialogActions>
        {plan && allowed("plan.delete", { createdBy: plan.createdBy }) && (
          <DeleteButton
            title={t("deleteTitle", { title: plan.title })}
            body={t("deleteBody")}
            onDelete={() => {
              dispatch({ type: "plan.delete", planId: plan.id });
              onClose();
            }}
          />
        )}
        <Button variant="secondary" onClick={onClose}>
          {common("cancel")}
        </Button>
        <Button type="submit">{common("save")}</Button>
      </DialogActions>
    </form>
  );
}
