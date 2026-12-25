"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { computeBalances, minimalTransfers, spendingByMember } from "@/domain/settlement";
import type { Payment } from "@/trip/snapshot";
import { newId } from "@/trip/new-id";
import { Button } from "@/ui/button";
import { CopyButton } from "@/ui/copy-button";

import { ConfirmDialog } from "./confirm-dialog";
import { useTrip } from "./context";

export function SettlePanel() {
  const t = useTranslations("Settle");
  const { view, dispatch, nameOf, formatAmount, allowed } = useTrip();
  const me = view.me.memberId;

  // A payment counts from the moment it is recorded, so nobody is asked to pay twice.
  const balances = computeBalances(view.expenses, view.payments);
  const mine = (transfer: { fromId: string; toId: string }) =>
    transfer.fromId === me || transfer.toId === me;
  // What I have to do myself comes first.
  const transfers = minimalTransfers(balances).sort((a, b) => Number(mine(b)) - Number(mine(a)));
  const spending = spendingByMember(view.expenses);
  const [undoing, setUndoing] = useState<Payment | null>(null);

  // For the group chat, so without the "(me)" that only makes sense on this screen.
  const plainName = (id: string) => view.members.find((m) => m.id === id)?.nickname ?? "";
  const summary = [
    t("summaryTitle", { trip: view.trip.name }),
    ...transfers.map((transfer) =>
      t("summaryLine", {
        from: plainName(transfer.fromId),
        to: plainName(transfer.toId),
        amount: formatAmount(transfer.amount),
      }),
    ),
  ].join("\n");
  const people = view.members.filter((member) => !member.removed || balances.get(member.id));

  return (
    <div className="space-y-10">
      <section>
        <h2 className="mb-2 text-xl font-bold">{t("transfersTitle")}</h2>
        {transfers.length === 0 ? (
          <p className="text-ink-muted">
            {view.expenses.length === 0 ? t("noExpenses") : t("allSettled")}
          </p>
        ) : (
          <ul className="divide-y divide-line rounded-2xl bg-surface">
            {transfers.map((transfer) => {
              const involved = { memberIds: [transfer.fromId, transfer.toId] };
              return (
                <li
                  key={`${transfer.fromId}-${transfer.toId}`}
                  className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3"
                >
                  <p className="min-w-0 flex-1">
                    <span className="block">
                      {t("transfer", { from: nameOf(transfer.fromId), to: nameOf(transfer.toId) })}
                    </span>
                    <strong className="text-xl tabular-nums">
                      {formatAmount(transfer.amount)}
                    </strong>
                  </p>
                  {allowed("payment.record", involved) && (
                    <Button
                      variant={mine(transfer) ? "primary" : "secondary"}
                      onClick={() => dispatch({ type: "payment.record", id: newId(), ...transfer })}
                    >
                      {t(
                        transfer.toId === me
                          ? "iReceived"
                          : transfer.fromId === me
                            ? "iSent"
                            : "markDone",
                      )}
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {transfers.length > 0 && (
          <CopyButton text={summary} className="mt-3">
            {t("copySummary")}
          </CopyButton>
        )}
      </section>

      {view.expenses.length > 0 && (
        <section>
          <h2 className="mb-2 text-xl font-bold">{t("balancesTitle")}</h2>
          <ul className="divide-y divide-line rounded-2xl bg-surface">
            {people.map((member) => {
              const balance = balances.get(member.id) ?? 0;
              return (
                <li key={member.id} className="px-4 py-3">
                  <p className="flex flex-wrap items-baseline justify-between gap-x-4">
                    <span>{nameOf(member.id)}</span>
                    <span
                      className={`whitespace-nowrap ${balance === 0 ? "text-ink-muted" : "font-semibold tabular-nums"}`}
                    >
                      {balance === 0
                        ? t("even")
                        : t(balance > 0 ? "toReceive" : "toPay", {
                            amount: formatAmount(Math.abs(balance)),
                          })}
                    </span>
                  </p>
                  <p className="text-sm text-ink-muted tabular-nums">
                    {t("spending", {
                      paid: formatAmount(spending.get(member.id)?.paid ?? 0),
                      share: formatAmount(spending.get(member.id)?.share ?? 0),
                    })}
                  </p>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {view.payments.length > 0 && (
        <section>
          <h2 className="mb-2 text-xl font-bold">{t("paymentsTitle")}</h2>
          <ul className="divide-y divide-line rounded-2xl bg-surface">
            {view.payments.map((payment) => (
              <li
                key={payment.id}
                className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3"
              >
                <p className="min-w-0 basis-full sm:flex-1 sm:basis-0">
                  <span className="block">
                    {t("transfer", { from: nameOf(payment.fromId), to: nameOf(payment.toId) })}
                  </span>
                  <strong className="tabular-nums">{formatAmount(payment.amount)}</strong>
                  <span className="text-sm text-ink-muted">
                    {" · "}
                    {t(payment.status)}
                  </span>
                </p>
                {payment.status === "sent" &&
                  payment.fromId !== me &&
                  allowed("payment.confirm", { memberIds: [payment.toId] }) && (
                    <Button
                      onClick={() => dispatch({ type: "payment.confirm", paymentId: payment.id })}
                    >
                      {t(payment.toId === me ? "confirm" : "markDone")}
                    </Button>
                  )}
                {allowed("payment.delete", {
                  createdBy: payment.createdBy,
                  memberIds: [payment.fromId, payment.toId],
                }) && (
                  <Button variant="quiet" onClick={() => setUndoing(payment)}>
                    {t("undo")}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
      <ConfirmDialog
        open={undoing !== null}
        title={t("undoTitle")}
        body={t("undoBody")}
        confirmLabel={t("undo")}
        onConfirm={() => undoing && dispatch({ type: "payment.delete", paymentId: undoing.id })}
        onClose={() => setUndoing(null)}
      />
    </div>
  );
}
