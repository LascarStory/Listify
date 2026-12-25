"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";

import type { Expense } from "@/trip/snapshot";
import { Button } from "@/ui/button";
import { Dialog, DialogActions } from "@/ui/dialog";

import { useTrip } from "./context";
import { ExpenseDialog } from "./expense-dialog";
import { PencilIcon } from "./icons";

const byDay = (expenses: readonly Expense[]) => {
  const days = new Map<string | null, Expense[]>();
  // Latest day first: that is the one people are still adding to.
  const sorted = [...expenses].sort((a, b) => (b.spentOn ?? "").localeCompare(a.spentOn ?? ""));
  for (const expense of sorted) {
    days.set(expense.spentOn, [...(days.get(expense.spentOn) ?? []), expense]);
  }
  return [...days];
};

export function ExpensesPanel() {
  const t = useTranslations("Expenses");
  const format = useFormatter();
  const { view, formatAmount } = useTrip();
  /** An expense id while editing, "new" while adding, null when closed. */
  const [open, setOpen] = useState<string | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);

  const total = view.expenses.reduce((sum, expense) => sum + expense.amount, 0);
  const myShare = view.expenses
    .flatMap((expense) => expense.shares)
    .filter((share) => share.memberId === view.me.memberId)
    .reduce((sum, share) => sum + share.amount, 0);
  const find = (id: string | null) => view.expenses.find((expense) => expense.id === id) ?? null;
  const viewed = find(viewing);

  return (
    <>
      <div className="flex items-end justify-between gap-4">
        <p>
          <span className="block text-sm font-semibold text-ink-muted">{t("total")}</span>
          <strong className="text-3xl font-extrabold tabular-nums">{formatAmount(total)}</strong>
          {total > 0 && (
            <span className="block text-ink-muted tabular-nums">
              {t("myShare", { amount: formatAmount(myShare) })}
            </span>
          )}
        </p>
        <Button className="shrink-0" onClick={() => setOpen("new")}>
          {t("add")}
        </Button>
      </div>

      {view.expenses.length === 0 && <p className="mt-6 text-ink-muted">{t("empty")}</p>}
      {byDay(view.expenses).map(([day, expenses]) => (
        <section key={day ?? "none"} className="mt-6">
          <h2 className="mb-2 text-sm font-semibold text-ink-muted">
            {day
              ? format.dateTime(new Date(day), { month: "long", day: "numeric", weekday: "short" })
              : t("noDate")}
          </h2>
          <ul className="divide-y divide-line rounded-2xl bg-surface">
            {expenses.map((expense) => (
              <ExpenseRow
                key={expense.id}
                expense={expense}
                onView={() => setViewing(expense.id)}
                onEdit={() => setOpen(expense.id)}
              />
            ))}
          </ul>
        </section>
      ))}

      <ExpenseDialog open={open !== null} expense={find(open)} onClose={() => setOpen(null)} />
      <Dialog
        open={viewed !== null}
        onClose={() => setViewing(null)}
        title={viewed?.label ?? t("detail")}
      >
        {viewed && <ExpenseDetail expense={viewed} onClose={() => setViewing(null)} />}
      </Dialog>
    </>
  );
}

function ExpenseRow({
  expense,
  onView,
  onEdit,
}: {
  expense: Expense;
  onView: () => void;
  onEdit: () => void;
}) {
  const t = useTranslations("Expenses");
  const { nameOf, formatAmount, allowed } = useTrip();
  const sharers = expense.shares.filter((share) => share.amount > 0).length;
  const editable = allowed("expense.update", {
    createdBy: expense.createdBy,
    memberIds: [expense.payerId],
  });

  return (
    <li className="flex items-center gap-1 pr-1">
      <button
        type="button"
        onClick={onView}
        className={`flex min-w-0 flex-1 items-center gap-3 rounded-2xl py-3 pl-4 text-left ${editable ? "" : "pr-3"}`}
      >
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">{expense.label}</span>
          <span className="block text-sm text-ink-muted">
            {t("paidBy", { name: nameOf(expense.payerId) })}
            {" · "}
            {t("sharedBy", { count: sharers })}
          </span>
        </span>
        <strong className="shrink-0 tabular-nums">{formatAmount(expense.amount)}</strong>
      </button>
      {editable && (
        <button
          type="button"
          onClick={onEdit}
          aria-label={t("edit", { label: expense.label })}
          className="grid size-11 shrink-0 place-items-center rounded-xl text-ink-muted hover:bg-canvas"
        >
          <PencilIcon />
        </button>
      )}
    </li>
  );
}

/** Everyone who pays a part may see how it was worked out, even if they cannot change it. */
function ExpenseDetail({ expense, onClose }: { expense: Expense; onClose: () => void }) {
  const t = useTranslations("Expenses");
  const common = useTranslations("Common");
  const { view, nameOf, formatAmount } = useTrip();
  // In the order people joined, like everywhere else. Shares arrive in no particular order.
  const position = new Map(view.members.map((member, index) => [member.id, index]));
  const shares = expense.shares
    .filter((share) => share.amount > 0)
    .sort((a, b) => (position.get(a.memberId) ?? 0) - (position.get(b.memberId) ?? 0));
  return (
    <>
      <p>
        <strong className="block text-3xl font-extrabold tabular-nums">
          {formatAmount(expense.amount)}
        </strong>
        <span className="text-ink-muted">
          {t("paidBy", { name: nameOf(expense.payerId) })}
          {" · "}
          {t(expense.split.mode)}
        </span>
      </p>
      <h3 className="mt-5 text-sm font-semibold">{t("shares")}</h3>
      <ul className="mt-1 divide-y divide-line">
        {shares.map((share) => (
          <li key={share.memberId} className="flex min-h-11 items-center justify-between gap-4">
            <span>{nameOf(share.memberId)}</span>
            <span className="tabular-nums">{formatAmount(share.amount)}</span>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-sm text-ink-muted">
        {t("addedBy", { name: nameOf(expense.createdBy) })}
      </p>
      <DialogActions>
        <Button variant="secondary" onClick={onClose}>
          {common("close")}
        </Button>
      </DialogActions>
    </>
  );
}
