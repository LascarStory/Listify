"use client";

import { useTranslations } from "next-intl";

import { computeBalances, minimalTransfers } from "@/domain/settlement";
import { newId } from "@/trip/new-id";
import { Button } from "@/ui/button";

import { useTrip } from "./context";

export function SettlePanel() {
  const t = useTranslations("Settle");
  const { view, dispatch, nameOf, formatAmount, allowed } = useTrip();
  const me = view.me.memberId;

  // A payment counts from the moment it is recorded, so nobody is asked to pay twice.
  const balances = computeBalances(view.expenses, view.payments);
  const transfers = minimalTransfers(balances);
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
              const receiving = allowed("payment.confirm", { memberIds: [transfer.toId] });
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
                      variant={transfer.fromId === me || receiving ? "primary" : "secondary"}
                      onClick={() => dispatch({ type: "payment.record", id: newId(), ...transfer })}
                    >
                      {receiving ? t("iReceived") : t("iSent")}
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {view.expenses.length > 0 && (
        <section>
          <h2 className="mb-2 text-xl font-bold">{t("balancesTitle")}</h2>
          <ul className="divide-y divide-line rounded-2xl bg-surface">
            {people.map((member) => {
              const balance = balances.get(member.id) ?? 0;
              return (
                <li
                  key={member.id}
                  className="flex min-h-12 items-center justify-between gap-4 px-4"
                >
                  <span>{nameOf(member.id)}</span>
                  <span className={balance === 0 ? "text-ink-muted" : "font-semibold tabular-nums"}>
                    {balance === 0
                      ? t("even")
                      : t(balance > 0 ? "toReceive" : "toPay", {
                          amount: formatAmount(Math.abs(balance)),
                        })}
                  </span>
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
                  allowed("payment.confirm", { memberIds: [payment.toId] }) && (
                    <Button
                      onClick={() => dispatch({ type: "payment.confirm", paymentId: payment.id })}
                    >
                      {t("confirm")}
                    </Button>
                  )}
                {allowed("payment.delete", {
                  createdBy: payment.createdBy,
                  memberIds: [payment.fromId, payment.toId],
                }) && (
                  <Button
                    variant="quiet"
                    onClick={() => dispatch({ type: "payment.delete", paymentId: payment.id })}
                  >
                    {t("undo")}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
