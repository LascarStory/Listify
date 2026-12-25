import { can, confirmsOnRecord } from "@/domain/permissions";
import { splitAmount, SplitError } from "@/domain/split";

import type { Command } from "./commands";
import type { Snapshot } from "./snapshot";

/**
 * Shows a command's effect before the server has answered. It only needs to
 * be a good guess: the next snapshot from the server replaces it. Commands the
 * member may not run, or that no longer apply, leave the snapshot unchanged.
 */
export function applyCommand(snapshot: Snapshot, command: Command, now: string): Snapshot {
  const me = snapshot.me.memberId;
  const actor = snapshot.me;

  switch (command.type) {
    case "item.check":
      return {
        ...snapshot,
        items: snapshot.items.map((item) =>
          item.id !== command.itemId
            ? item
            : {
                ...item,
                checkedBy: command.checked
                  ? [...new Set([...item.checkedBy, me])]
                  : item.checkedBy.filter((id) => id !== me),
              },
        ),
      };

    case "item.add": {
      const known = new Set(snapshot.items.map((item) => item.id));
      const added = command.items
        .filter((item) => !known.has(item.id))
        .map((item) => ({ ...item, assigneeId: null, createdBy: me, checkedBy: [] }));
      return { ...snapshot, items: [...snapshot.items, ...added] };
    }

    case "item.update":
      return {
        ...snapshot,
        items: snapshot.items.map((item) =>
          item.id === command.itemId && can(actor, "item.update", { createdBy: item.createdBy })
            ? {
                ...item,
                text: command.text,
                date: command.date,
                kind: command.kind,
                assigneeId: command.assigneeId,
              }
            : item,
        ),
      };

    case "item.delete":
      return {
        ...snapshot,
        items: snapshot.items.filter(
          (item) =>
            item.id !== command.itemId || !can(actor, "item.delete", { createdBy: item.createdBy }),
        ),
      };

    case "plan.add": {
      const { type: _, ...plan } = command;
      if (snapshot.plans.some((existing) => existing.id === plan.id)) return snapshot;
      return { ...snapshot, plans: [...snapshot.plans, { ...plan, createdBy: me }] };
    }

    case "plan.update": {
      const { type: _, planId, ...fields } = command;
      return {
        ...snapshot,
        plans: snapshot.plans.map((plan) => (plan.id === planId ? { ...plan, ...fields } : plan)),
      };
    }

    case "plan.delete":
      return {
        ...snapshot,
        plans: snapshot.plans.filter(
          (plan) =>
            plan.id !== command.planId || !can(actor, "plan.delete", { createdBy: plan.createdBy }),
        ),
      };

    case "expense.add":
    case "expense.update": {
      const expenseId = command.type === "expense.add" ? command.id : command.expenseId;
      const existing = snapshot.expenses.find((expense) => expense.id === expenseId);
      if (command.type === "expense.add" ? existing : !existing) return snapshot;

      let shares;
      try {
        shares = splitAmount(command.amount, command.split);
      } catch (error) {
        if (error instanceof SplitError) return snapshot;
        throw error;
      }
      const expense = {
        id: expenseId,
        label: command.label,
        amount: command.amount,
        payerId: command.payerId,
        spentOn: command.spentOn,
        split: command.split,
        shares,
        createdBy: existing?.createdBy ?? me,
        createdAt: existing?.createdAt ?? now,
      };
      return {
        ...snapshot,
        expenses: existing
          ? snapshot.expenses.map((e) => (e.id === expenseId ? expense : e))
          : [...snapshot.expenses, expense],
      };
    }

    case "expense.delete":
      return {
        ...snapshot,
        expenses: snapshot.expenses.filter((expense) => expense.id !== command.expenseId),
      };

    case "payment.record": {
      if (snapshot.payments.some((payment) => payment.id === command.id)) return snapshot;
      const confirmed = confirmsOnRecord(actor, command);
      return {
        ...snapshot,
        payments: [
          ...snapshot.payments,
          {
            id: command.id,
            fromId: command.fromId,
            toId: command.toId,
            amount: command.amount,
            status: confirmed ? "confirmed" : "sent",
            createdBy: me,
            createdAt: now,
          },
        ],
      };
    }

    case "payment.confirm":
      return {
        ...snapshot,
        payments: snapshot.payments.map((payment) =>
          payment.id === command.paymentId ? { ...payment, status: "confirmed" } : payment,
        ),
      };

    case "payment.delete":
      return {
        ...snapshot,
        payments: snapshot.payments.filter((payment) => payment.id !== command.paymentId),
      };

    case "member.rename":
      return {
        ...snapshot,
        members: snapshot.members.map((member) =>
          member.id === command.memberId ? { ...member, nickname: command.nickname } : member,
        ),
      };

    case "trip.update":
      return { ...snapshot, trip: { ...snapshot.trip, ...command.details } };

    // These wait for the server: guessing their result would mislead.
    case "member.remove":
    case "link.rotate":
    case "trip.delete":
      return snapshot;
  }
}
