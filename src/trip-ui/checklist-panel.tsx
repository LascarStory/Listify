"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useState, type FormEvent } from "react";

import { itemProgress, MAX_ITEM_TEXT } from "@/domain/checklist";
import type { Item } from "@/trip/snapshot";
import { newId } from "@/trip/new-id";
import { Button } from "@/ui/button";
import { inputClass } from "@/ui/field";

import { BulkAddDialog } from "./bulk-add-dialog";
import { useTrip } from "./context";
import { ItemDialog } from "./item-dialog";

export function ChecklistPanel() {
  const t = useTranslations("Checklist");
  const format = useFormatter();
  const { view, activeMembers, dispatch } = useTrip();
  const [text, setText] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [bulkOpen, setBulkOpen] = useState(false);

  const memberIds = activeMembers.map((member) => member.id);
  const done = view.items.filter(
    (item) => itemProgress(item.kind, item.checkedBy, memberIds).complete,
  ).length;

  // Undated items first, then day by day.
  const groups = new Map<string | null, Item[]>();
  for (const item of [...view.items].sort((a, b) => (a.date ?? "").localeCompare(b.date ?? ""))) {
    groups.set(item.date, [...(groups.get(item.date) ?? []), item]);
  }

  const add = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return;
    dispatch({
      type: "item.add",
      items: [{ id: newId(), text: trimmed, date: null, kind: "each" }],
    });
    setText("");
  };

  const editingItem = view.items.find((item) => item.id === editing);

  return (
    <>
      {view.items.length === 0 ? (
        <p className="text-ink-muted">{t("empty")}</p>
      ) : (
        <p className="font-semibold">{t("progress", { done, total: view.items.length })}</p>
      )}

      {[...groups].map(([date, items]) => (
        <section key={date ?? "none"} className="mt-6">
          <h2 className="mb-2 text-sm font-semibold text-ink-muted">
            {date
              ? format.dateTime(new Date(date), { month: "long", day: "numeric", weekday: "short" })
              : t("noDate")}
          </h2>
          <ul className="divide-y divide-line rounded-2xl bg-surface">
            {items.map((item) => (
              <ItemRow key={item.id} item={item} onEdit={() => setEditing(item.id)} />
            ))}
          </ul>
        </section>
      ))}

      <form onSubmit={add} className="mt-6 flex gap-2">
        <input
          value={text}
          onChange={(event) => setText(event.target.value)}
          maxLength={MAX_ITEM_TEXT}
          aria-label={t("addLabel")}
          placeholder={t("addPlaceholder")}
          enterKeyHint="done"
          className={inputClass}
        />
        <Button type="submit" className="shrink-0">
          {t("add")}
        </Button>
      </form>
      <Button variant="quiet" className="mt-2 px-0" onClick={() => setBulkOpen(true)}>
        {t("bulk")}
      </Button>

      <ItemDialog item={editingItem ?? null} onClose={() => setEditing(null)} />
      <BulkAddDialog open={bulkOpen} onClose={() => setBulkOpen(false)} />
    </>
  );
}

function ItemRow({ item, onEdit }: { item: Item; onEdit: () => void }) {
  const t = useTranslations("Checklist");
  const { view, activeMembers, dispatch, nameOf } = useTrip();
  const me = view.me.memberId;

  const progress = itemProgress(
    item.kind,
    item.checkedBy,
    activeMembers.map((member) => member.id),
  );
  const mine = item.checkedBy.includes(me);
  // A shared task someone else finished is theirs to undo, not mine.
  const doneByOther = item.kind === "one" && progress.complete && !mine;
  const checked = item.kind === "one" ? progress.complete : mine;

  const status =
    item.kind === "each"
      ? t("eachProgress", { done: progress.done, needed: progress.needed })
      : progress.complete
        ? t("doneBy", { names: item.checkedBy.map(nameOf).join(", ") })
        : item.assigneeId
          ? t("assigned", { name: nameOf(item.assigneeId) })
          : "";

  return (
    <li className="flex items-center gap-1 pr-1 pl-4">
      <label className="flex min-h-14 flex-1 items-center gap-3 py-2">
        <input
          type="checkbox"
          checked={checked}
          disabled={doneByOther}
          onChange={(event) =>
            dispatch({ type: "item.check", itemId: item.id, checked: event.target.checked })
          }
          className="size-6 shrink-0 accent-accent-solid"
        />
        <span className={checked ? "text-ink-muted line-through" : ""}>{item.text}</span>
      </label>
      <span className="shrink-0 text-right text-sm text-ink-muted">{status}</span>
      <button
        type="button"
        onClick={onEdit}
        aria-label={t("edit", { text: item.text })}
        className="grid size-11 shrink-0 place-items-center rounded-xl text-ink-muted"
      >
        <svg viewBox="0 0 24 24" className="size-5" fill="currentColor" aria-hidden="true">
          <circle cx="5" cy="12" r="2" />
          <circle cx="12" cy="12" r="2" />
          <circle cx="19" cy="12" r="2" />
        </svg>
      </button>
    </li>
  );
}
