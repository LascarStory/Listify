"use client";

import { useTranslations } from "next-intl";
import { useId, useState, type FormEvent } from "react";

import { localDay } from "@/domain/calendar";
import { amountToInput, parseAmount } from "@/domain/money";
import { MAX_WEIGHT, splitAmount, SplitError } from "@/domain/split";
import { LIMITS, type SplitSpec } from "@/trip/commands";
import { newId } from "@/trip/new-id";
import type { Expense } from "@/trip/snapshot";
import { Button } from "@/ui/button";
import { Dialog, DialogActions } from "@/ui/dialog";
import { Field, FieldError, inputClass } from "@/ui/field";

import { useTrip } from "./context";
import { DeleteButton } from "./delete-button";

type Mode = SplitSpec["mode"];
const MODES: readonly Mode[] = ["equal", "weights", "exact"];

export function ExpenseDialog({
  open,
  expense,
  onClose,
}: {
  open: boolean;
  expense: Expense | null;
  onClose: () => void;
}) {
  const t = useTranslations("Expenses");
  return (
    <Dialog open={open} onClose={onClose} title={t(expense ? "editTitle" : "addTitle")}>
      <ExpenseForm expense={expense} onClose={onClose} />
    </Dialog>
  );
}

/** What each member has typed, per split mode. Kept separately so switching modes loses nothing. */
function initialInputs(
  expense: Expense | null,
  memberIds: string[],
  currency: Parameters<typeof amountToInput>[1],
) {
  const split = expense?.split;
  return {
    included: new Set(split?.mode === "equal" ? split.memberIds : memberIds),
    weights: Object.fromEntries(
      memberIds.map((id) => [
        id,
        split?.mode === "weights"
          ? String(split.weights.find((w) => w.memberId === id)?.weight ?? 0)
          : "1",
      ]),
    ),
    amounts: Object.fromEntries(
      memberIds.map((id) => {
        const amount =
          split?.mode === "exact" ? split.amounts.find((a) => a.memberId === id)?.amount : 0;
        return [id, amount ? amountToInput(amount, currency) : ""];
      }),
    ),
  };
}

function ExpenseForm({ expense, onClose }: { expense: Expense | null; onClose: () => void }) {
  const t = useTranslations("Expenses");
  const common = useTranslations("Common");
  const { view, dispatch, nameOf, formatAmount, allowed } = useTrip();
  const { currency } = view.trip;
  const payerSelectId = useId();

  // Someone who left can still appear in an old expense, so keep them selectable there.
  const involved = new Set(
    expense ? [expense.payerId, ...expense.shares.map((s) => s.memberId)] : [],
  );
  const memberIds = view.members
    .filter((member) => !member.removed || involved.has(member.id))
    .map((member) => member.id);

  const [label, setLabel] = useState(expense?.label ?? "");
  const [amountText, setAmountText] = useState(
    expense ? amountToInput(expense.amount, currency) : "",
  );
  const [payerId, setPayerId] = useState(expense?.payerId ?? view.me.memberId);
  const [spentOn, setSpentOn] = useState(expense ? (expense.spentOn ?? "") : localDay(new Date()));
  const [mode, setMode] = useState<Mode>(expense?.split.mode ?? "equal");
  const [inputs, setInputs] = useState(() => initialInputs(expense, memberIds, currency));
  const [submitted, setSubmitted] = useState(false);

  const amount = parseAmount(amountText, currency);

  const split: SplitSpec =
    mode === "equal"
      ? { mode, memberIds: memberIds.filter((id) => inputs.included.has(id)) }
      : mode === "weights"
        ? {
            mode,
            weights: memberIds
              .map((memberId) => ({ memberId, weight: Number(inputs.weights[memberId]) }))
              .filter(({ weight }) => Number.isInteger(weight) && weight > 0),
          }
        : {
            mode,
            amounts: memberIds
              .map((memberId) => ({
                memberId,
                amount: parseAmount(inputs.amounts[memberId] ?? "", currency) ?? 0,
              }))
              .filter((entry) => entry.amount > 0),
          };

  let shares: { memberId: string; amount: number }[] = [];
  let splitError: "members" | "sum" | null = null;
  if (amount !== null) {
    try {
      shares = splitAmount(amount, split);
    } catch (error) {
      if (!(error instanceof SplitError)) throw error;
      splitError = error.code === "sum_mismatch" ? "sum" : "members";
    }
  }
  const shareOf = (memberId: string) => shares.find((s) => s.memberId === memberId)?.amount ?? 0;
  const assigned =
    split.mode === "exact" ? split.amounts.reduce((sum, entry) => sum + entry.amount, 0) : 0;

  const error = !label.trim()
    ? "label"
    : amount === null
      ? "amount"
      : splitError
        ? splitError
        : null;

  const save = (event: FormEvent) => {
    event.preventDefault();
    setSubmitted(true);
    if (error || amount === null) return;
    const fields = {
      label: label.trim(),
      amount,
      payerId,
      spentOn: spentOn || null,
      split,
    };
    dispatch(
      expense
        ? { type: "expense.update", expenseId: expense.id, ...fields }
        : { type: "expense.add", id: newId(), ...fields },
    );
    onClose();
  };

  const setInput = (kind: "weights" | "amounts", memberId: string, value: string) =>
    setInputs((current) => ({ ...current, [kind]: { ...current[kind], [memberId]: value } }));

  return (
    <form onSubmit={save} noValidate className="space-y-4">
      <Field
        label={t("label")}
        value={label}
        onChange={(event) => setLabel(event.target.value)}
        maxLength={LIMITS.expenseLabel}
        placeholder={t("labelPlaceholder")}
        error={submitted && error === "label" ? t("errors.label") : null}
      />
      <Field
        label={t("amount")}
        suffix={currency}
        value={amountText}
        onChange={(event) => setAmountText(event.target.value)}
        inputMode="decimal"
        autoComplete="off"
        hint={amount !== null ? formatAmount(amount) : undefined}
        error={submitted && error === "amount" ? t("errors.amount") : null}
      />
      <div>
        <label htmlFor={payerSelectId} className="mb-1 block text-sm font-semibold">
          {t("payer")}
        </label>
        <select
          id={payerSelectId}
          value={payerId}
          onChange={(event) => setPayerId(event.target.value)}
          className={inputClass}
        >
          {memberIds.map((id) => (
            <option key={id} value={id}>
              {nameOf(id)}
            </option>
          ))}
        </select>
      </div>

      <Field
        label={t("date")}
        type="date"
        value={spentOn}
        onChange={(event) => setSpentOn(event.target.value)}
      />

      <fieldset>
        <legend className="mb-1 text-sm font-semibold">{t("split")}</legend>
        <div className="grid grid-cols-3 gap-2">
          {MODES.map((option) => (
            <label
              key={option}
              className="flex min-h-11 items-center justify-center gap-2 rounded-xl border border-line px-2 text-center has-checked:border-2 has-checked:border-accent-solid has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent"
            >
              <input
                type="radio"
                name="split-mode"
                checked={mode === option}
                onChange={() => setMode(option)}
                className="sr-only"
              />
              {t(option)}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-1 text-sm font-semibold">{t("who")}</legend>
        <ul className="divide-y divide-line">
          {memberIds.map((id) => (
            <li key={id} className="flex min-h-12 items-center gap-3 py-1">
              {mode === "equal" ? (
                <label className="flex min-h-11 flex-1 items-center gap-3">
                  <input
                    type="checkbox"
                    checked={inputs.included.has(id)}
                    onChange={(event) =>
                      setInputs((current) => {
                        const included = new Set(current.included);
                        if (event.target.checked) included.add(id);
                        else included.delete(id);
                        return { ...current, included };
                      })
                    }
                    className="size-5 shrink-0 accent-accent-solid"
                  />
                  {nameOf(id)}
                </label>
              ) : (
                <>
                  <span className="flex-1" aria-hidden="true">
                    {nameOf(id)}
                  </span>
                  <input
                    aria-label={t(mode === "weights" ? "weightOf" : "amountOf", {
                      name: nameOf(id),
                    })}
                    value={(mode === "weights" ? inputs.weights[id] : inputs.amounts[id]) ?? ""}
                    onChange={(event) =>
                      setInput(mode === "weights" ? "weights" : "amounts", id, event.target.value)
                    }
                    inputMode={mode === "weights" ? "numeric" : "decimal"}
                    maxLength={mode === "weights" ? String(MAX_WEIGHT).length : 15}
                    autoComplete="off"
                    placeholder="0"
                    className={`${inputClass} w-28 text-right`}
                  />
                </>
              )}
              {mode !== "exact" && (
                <span className="w-24 shrink-0 text-right text-sm text-ink-muted tabular-nums">
                  {formatAmount(shareOf(id))}
                </span>
              )}
            </li>
          ))}
        </ul>
        {mode === "exact" && amount !== null && assigned !== amount && (
          <p className="mt-2 text-sm text-ink-muted" role="status">
            {assigned < amount
              ? t("remaining", { amount: formatAmount(amount - assigned) })
              : t("over", { amount: formatAmount(assigned - amount) })}
          </p>
        )}
        {submitted && (error === "members" || error === "sum") && (
          <FieldError>{t(`errors.${error}`)}</FieldError>
        )}
      </fieldset>

      <DialogActions>
        {expense &&
          allowed("expense.delete", {
            createdBy: expense.createdBy,
            memberIds: [expense.payerId],
          }) && (
            <DeleteButton
              title={t("deleteTitle", { label: expense.label })}
              body={t("deleteBody")}
              onDelete={() => {
                dispatch({ type: "expense.delete", expenseId: expense.id });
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
