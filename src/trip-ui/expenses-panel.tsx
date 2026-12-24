"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { Button } from "@/ui/button";

import { useTrip } from "./context";
import { ExpenseDialog } from "./expense-dialog";

export function ExpensesPanel() {
  const t = useTranslations("Expenses");
  const { view, nameOf, formatAmount, allowed } = useTrip();
  /** An expense id while editing, "new" while adding, null when closed. */
  const [open, setOpen] = useState<string | null>(null);

  const total = view.expenses.reduce((sum, expense) => sum + expense.amount, 0);
  const editing = view.expenses.find((expense) => expense.id === open) ?? null;

  return (
    <>
      <div className="flex items-end justify-between gap-4">
        <p>
          <span className="block text-sm font-semibold text-ink-muted">{t("total")}</span>
          <strong className="text-3xl font-extrabold tabular-nums">{formatAmount(total)}</strong>
        </p>
        <Button onClick={() => setOpen("new")}>{t("add")}</Button>
      </div>

      {view.expenses.length === 0 ? (
        <p className="mt-6 text-ink-muted">{t("empty")}</p>
      ) : (
        <ul className="mt-6 divide-y divide-line rounded-2xl bg-surface">
          {view.expenses.map((expense) => {
            const sharers = expense.shares.filter((share) => share.amount > 0).length;
            const editable = allowed("expense.update", {
              createdBy: expense.createdBy,
              memberIds: [expense.payerId],
            });
            return (
              <li key={expense.id} className="flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{expense.label}</p>
                  <p className="text-sm text-ink-muted">
                    {t("paidBy", { name: nameOf(expense.payerId) })}
                    {" · "}
                    {t("sharedBy", { count: sharers })}
                  </p>
                </div>
                <strong className="shrink-0 tabular-nums">{formatAmount(expense.amount)}</strong>
                {editable && (
                  <button
                    type="button"
                    onClick={() => setOpen(expense.id)}
                    aria-label={t("edit", { label: expense.label })}
                    className="grid size-11 shrink-0 place-items-center rounded-xl text-ink-muted"
                  >
                    <svg
                      viewBox="0 0 24 24"
                      className="size-5"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M4 20h4L19 9l-4-4L4 16v4ZM13.5 6.5l4 4" />
                    </svg>
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <ExpenseDialog open={open !== null} expense={editing} onClose={() => setOpen(null)} />
    </>
  );
}
