"use client";

import { useTranslations } from "next-intl";
import { useId, useState, type FormEvent } from "react";

import { ITEM_KINDS, MAX_ITEM_TEXT, type ItemKind } from "@/domain/checklist";
import type { Item } from "@/trip/snapshot";
import { Button } from "@/ui/button";
import { Dialog, DialogActions } from "@/ui/dialog";
import { Field, inputClass } from "@/ui/field";

import { useTrip } from "./context";

export function ItemDialog({ item, onClose }: { item: Item | null; onClose: () => void }) {
  const t = useTranslations("Checklist");
  return (
    <Dialog open={item !== null} onClose={onClose} title={t("editTitle")}>
      {item && <ItemForm item={item} onClose={onClose} />}
    </Dialog>
  );
}

function ItemForm({ item, onClose }: { item: Item; onClose: () => void }) {
  const t = useTranslations("Checklist");
  const common = useTranslations("Common");
  const { activeMembers, dispatch, allowed, nameOf } = useTrip();
  const assigneeId = useId();

  const [text, setText] = useState(item.text);
  const [date, setDate] = useState(item.date ?? "");
  const [kind, setKind] = useState<ItemKind>(item.kind);
  const [assignee, setAssignee] = useState(item.assigneeId ?? "");

  const save = (event: FormEvent) => {
    event.preventDefault();
    if (!text.trim()) return;
    dispatch({
      type: "item.update",
      itemId: item.id,
      text: text.trim(),
      date: date || null,
      kind,
      // Only a task for one person can be somebody's job.
      assigneeId: kind === "one" && assignee ? assignee : null,
    });
    onClose();
  };

  return (
    <form onSubmit={save} className="space-y-4">
      <Field
        label={t("text")}
        value={text}
        onChange={(event) => setText(event.target.value)}
        maxLength={MAX_ITEM_TEXT}
        required
      />
      <Field
        label={t("date")}
        type="date"
        value={date}
        onChange={(event) => setDate(event.target.value)}
      />
      <fieldset>
        <legend className="mb-1 text-sm font-semibold">{t("kind")}</legend>
        <div className="grid grid-cols-2 gap-2">
          {ITEM_KINDS.map((option) => (
            <label
              key={option}
              className="flex min-h-11 items-start gap-2 rounded-xl border border-line p-3 has-checked:border-2 has-checked:border-accent-solid"
            >
              <input
                type="radio"
                name="kind"
                value={option}
                checked={kind === option}
                onChange={() => setKind(option)}
                className="mt-1 accent-accent-solid"
              />
              <span>
                <span className="block font-semibold">
                  {t(option === "each" ? "kindEach" : "kindOne")}
                </span>
                <span className="block text-sm text-ink-muted">
                  {t(option === "each" ? "kindEachHint" : "kindOneHint")}
                </span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      {kind === "one" && (
        <div>
          <label htmlFor={assigneeId} className="mb-1 block text-sm font-semibold">
            {t("assignee")}
          </label>
          <select
            id={assigneeId}
            value={assignee}
            onChange={(event) => setAssignee(event.target.value)}
            className={inputClass}
          >
            <option value="">{t("noAssignee")}</option>
            {activeMembers.map((member) => (
              <option key={member.id} value={member.id}>
                {nameOf(member.id)}
              </option>
            ))}
          </select>
        </div>
      )}
      <DialogActions>
        {allowed("item.delete", { createdBy: item.createdBy }) && (
          <Button
            variant="danger"
            className="mr-auto"
            onClick={() => {
              dispatch({ type: "item.delete", itemId: item.id });
              onClose();
            }}
          >
            {common("delete")}
          </Button>
        )}
        <Button variant="secondary" onClick={onClose}>
          {common("cancel")}
        </Button>
        <Button type="submit">{common("save")}</Button>
      </DialogActions>
    </form>
  );
}
