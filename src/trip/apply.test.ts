import { describe, expect, it } from "vitest";

import { applyCommand } from "./apply";
import type { Command } from "./commands";
import { IDS, tripSnapshot } from "./fixtures";

const NOW = "2027-01-02T00:00:00.000Z";
const asBen = (command: Command) => applyCommand(tripSnapshot("ben"), command, NOW);
const asAnn = (command: Command) => applyCommand(tripSnapshot("ann"), command, NOW);

describe("applyCommand", () => {
  it("checks and unchecks an item for the member only", () => {
    const checked = asBen({ type: "item.check", itemId: IDS.item, checked: true });
    expect(checked.items[0]!.checkedBy).toEqual([IDS.ann, IDS.ben]);

    const again = applyCommand(
      checked,
      { type: "item.check", itemId: IDS.item, checked: true },
      NOW,
    );
    expect(again.items[0]!.checkedBy).toEqual([IDS.ann, IDS.ben]);

    const unchecked = applyCommand(
      again,
      { type: "item.check", itemId: IDS.item, checked: false },
      NOW,
    );
    expect(unchecked.items[0]!.checkedBy).toEqual([IDS.ann]);
  });

  it("adds items once, even if the command is applied twice", () => {
    const command: Command = {
      type: "item.add",
      items: [{ id: IDS.other, text: "Charger", date: "2027-01-03", kind: "one" }],
    };
    const once = asBen(command);
    const twice = applyCommand(once, command, NOW);
    expect(twice.items).toHaveLength(2);
    expect(twice.items[1]).toMatchObject({ text: "Charger", createdBy: IDS.ben, checkedBy: [] });
  });

  it("lets any member edit an item but only its creator or the owner delete it", () => {
    const edit: Command = {
      type: "item.update",
      itemId: IDS.item,
      text: "Passport and visa",
      date: "2027-01-03",
      kind: "one",
      assigneeId: IDS.cho,
    };
    expect(asBen(edit).items[0]).toMatchObject({ text: "Passport and visa", assigneeId: IDS.cho });

    const remove: Command = { type: "item.delete", itemId: IDS.item };
    expect(asBen(remove).items).toHaveLength(1);
    expect(asAnn(remove).items).toHaveLength(0);
  });

  it("adds an expense with exact shares", () => {
    const next = asBen({
      type: "expense.add",
      id: IDS.other,
      label: "Dinner",
      amount: 10000,
      payerId: IDS.ben,
      spentOn: "2027-01-03",
      split: { mode: "equal", memberIds: [IDS.ann, IDS.ben, IDS.cho] },
    });
    expect(next.expenses[1]).toMatchObject({ createdBy: IDS.ben, createdAt: NOW });
    expect(next.expenses[1]!.shares.map((s) => s.amount)).toEqual([3334, 3333, 3333]);
  });

  it("ignores an expense that cannot be split or already exists", () => {
    const base = tripSnapshot("ben");
    const bad: Command = {
      type: "expense.add",
      id: IDS.other,
      label: "Dinner",
      amount: 100,
      payerId: IDS.ben,
      spentOn: "2027-01-03",
      split: { mode: "exact", amounts: [{ memberId: IDS.ben, amount: 1 }] },
    };
    expect(applyCommand(base, bad, NOW)).toBe(base);
    expect(applyCommand(base, { ...bad, id: IDS.expense }, NOW)).toBe(base);
  });

  it("updates an expense in place and keeps who created it", () => {
    const next = asBen({
      type: "expense.update",
      expenseId: IDS.expense,
      label: "Hotel (2 nights)",
      amount: 12000,
      payerId: IDS.ann,
      spentOn: "2027-01-03",
      split: { mode: "equal", memberIds: [IDS.ann, IDS.ben] },
    });
    expect(next.expenses).toHaveLength(1);
    expect(next.expenses[0]).toMatchObject({ label: "Hotel (2 nights)", createdBy: IDS.ann });
    expect(next.expenses[0]!.shares).toHaveLength(2);

    const missing = tripSnapshot("ben");
    const unknown: Command = {
      type: "expense.update",
      expenseId: IDS.other,
      label: "x",
      amount: 1,
      payerId: IDS.ann,
      spentOn: "2027-01-03",
      split: { mode: "equal", memberIds: [IDS.ann] },
    };
    expect(applyCommand(missing, unknown, NOW)).toBe(missing);
  });

  it("adds a plan once, edits it, and lets only its creator or the owner delete it", () => {
    const fields = { date: "2027-01-04", time: null, title: "Hike", place: null, note: "Water" };
    const add: Command = { type: "plan.add", id: IDS.other, ...fields };
    const once = asBen(add);
    expect(once.plans[1]).toEqual({ id: IDS.other, ...fields, createdBy: IDS.ben });
    expect(applyCommand(once, add, NOW)).toBe(once);

    const edited = asBen({ type: "plan.update", planId: IDS.plan, ...fields });
    expect(edited.plans).toEqual([{ id: IDS.plan, ...fields, createdBy: IDS.ann }]);

    const remove: Command = { type: "plan.delete", planId: IDS.plan };
    expect(asBen(remove).plans).toHaveLength(1);
    expect(asAnn(remove).plans).toHaveLength(0);
  });

  it("removes an expense", () => {
    expect(asAnn({ type: "expense.delete", expenseId: IDS.expense }).expenses).toEqual([]);
  });

  it("marks a payment confirmed only when the receiver or owner records it", () => {
    const record = (id: string): Command => ({
      type: "payment.record",
      id,
      fromId: IDS.ben,
      toId: IDS.ann,
      amount: 3000,
    });
    expect(asBen(record(IDS.payment)).payments[0]).toMatchObject({ status: "sent" });
    expect(asAnn(record(IDS.payment)).payments[0]).toMatchObject({ status: "confirmed" });

    const sent = asBen(record(IDS.payment));
    expect(applyCommand(sent, record(IDS.payment), NOW)).toBe(sent);

    const confirmed = applyCommand(sent, { type: "payment.confirm", paymentId: IDS.payment }, NOW);
    expect(confirmed.payments[0]!.status).toBe("confirmed");
    expect(
      applyCommand(confirmed, { type: "payment.delete", paymentId: IDS.payment }, NOW).payments,
    ).toEqual([]);
  });

  it("marks a payment to me as confirmed", () => {
    const next = asBen({
      type: "payment.record",
      id: IDS.payment,
      fromId: IDS.cho,
      toId: IDS.ben,
      amount: 500,
    });
    expect(next.payments[0]!.status).toBe("confirmed");
  });

  it("renames a member and updates trip details", () => {
    const renamed = asBen({ type: "member.rename", memberId: IDS.ben, nickname: "Benny" });
    expect(renamed.members[1]!.nickname).toBe("Benny");

    const updated = asAnn({
      type: "trip.update",
      details: { name: "Jeju 2027", startDate: null, endDate: null },
    });
    expect(updated.trip).toMatchObject({ name: "Jeju 2027", startDate: null, version: 1 });
  });

  it.each<Command>([
    { type: "member.remove", memberId: IDS.cho },
    { type: "link.rotate" },
    { type: "trip.delete" },
  ])("waits for the server on $type", (command) => {
    const base = tripSnapshot("ann");
    expect(applyCommand(base, command, NOW)).toBe(base);
  });
});
