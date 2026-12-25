import * as fc from "fast-check";
import { describe, expect, it } from "vitest";

import {
  computeBalances,
  EXACT_SEARCH_LIMIT,
  minimalTransfers,
  spendingByMember,
  type SettledExpense,
  type Transfer,
} from "./settlement";
import { splitAmount } from "./split";

const expense = (amount: number, payerId: string, memberIds: string[]): SettledExpense => ({
  amount,
  payerId,
  shares: splitAmount(amount, { mode: "equal", memberIds }),
});

function apply(balances: ReadonlyMap<string, number>, transfers: readonly Transfer[]) {
  const after = new Map(balances);
  for (const { fromId, toId, amount } of transfers) {
    after.set(fromId, (after.get(fromId) ?? 0) + amount);
    after.set(toId, (after.get(toId) ?? 0) - amount);
  }
  return [...after.values()];
}

/** Slow reference: tries every way to split the members into groups. */
function fewestTransfersBySearch(values: number[]): number {
  const open = values.filter((v) => v !== 0);
  let mostGroups = 0;
  const search = (rest: number[], groups: number) => {
    if (rest.length === 0) {
      mostGroups = Math.max(mostGroups, groups);
      return;
    }
    const [first, ...others] = rest;
    for (let mask = 0; mask < 1 << others.length; mask++) {
      const picked = others.filter((_, i) => mask & (1 << i));
      if (first! + picked.reduce((a, b) => a + b, 0) !== 0) continue;
      search(
        others.filter((_, i) => !(mask & (1 << i))),
        groups + 1,
      );
    }
  };
  search(open, 0);
  return open.length - mostGroups;
}

/** Balances that sum to zero, built from random expenses. */
const balancesOf = (maxMembers: number) =>
  fc
    .array(
      fc.record({
        amount: fc.integer({ min: 1, max: 5_000_000 }),
        payer: fc.integer({ min: 0, max: maxMembers - 1 }),
        members: fc.uniqueArray(fc.integer({ min: 0, max: maxMembers - 1 }), { minLength: 1 }),
      }),
      { minLength: 1, maxLength: 12 },
    )
    .map((rows) =>
      computeBalances(
        rows.map((row) =>
          expense(
            row.amount,
            `m${row.payer}`,
            row.members.map((m) => `m${m}`),
          ),
        ),
        [],
      ),
    );

describe("computeBalances", () => {
  it("credits the payer and debits each share", () => {
    const balances = computeBalances([expense(9000, "a", ["a", "b", "c"])], []);
    expect(Object.fromEntries(balances)).toEqual({ a: 6000, b: -3000, c: -3000 });
  });

  it("moves balances when a payment is recorded", () => {
    const balances = computeBalances(
      [expense(9000, "a", ["a", "b", "c"])],
      [{ fromId: "b", toId: "a", amount: 3000 }],
    );
    expect(Object.fromEntries(balances)).toEqual({ a: 3000, b: 0, c: -3000 });
  });

  it("always sums to zero", () => {
    fc.assert(
      fc.property(balancesOf(8), (balances) => {
        expect([...balances.values()].reduce((a, b) => a + b, 0)).toBe(0);
      }),
    );
  });
});

describe("minimalTransfers", () => {
  it("returns nothing when everyone is settled", () => {
    expect(minimalTransfers(new Map([["a", 0]]))).toEqual([]);
  });

  it("finds three transfers where pairing largest-first needs four", () => {
    // The old app's method produced four transfers for this trip.
    const balances = computeBalances(
      [expense(8000, "b", ["x"]), expense(5000, "a", ["y"]), expense(4000, "a", ["z"])],
      [],
    );
    const transfers = minimalTransfers(balances);
    expect(transfers).toHaveLength(3);
    expect(transfers).toContainEqual({ fromId: "x", toId: "b", amount: 8000 });
  });

  it("asks each person for exactly what they owe after an uneven split", () => {
    const balances = computeBalances(
      [expense(10000, "a", ["a", "b", "c", "d", "e", "f", "g"])],
      [],
    );
    const transfers = minimalTransfers(balances);
    expect(transfers.map((t) => t.amount).sort()).toEqual([1428, 1428, 1428, 1429, 1429, 1429]);
    for (const transfer of transfers) {
      expect(transfer.amount).toBe(-balances.get(transfer.fromId)!);
    }
  });

  it("settles every balance exactly, with positive amounts", () => {
    fc.assert(
      fc.property(balancesOf(10), (balances) => {
        const transfers = minimalTransfers(balances);
        expect(apply(balances, transfers).every((v) => v === 0)).toBe(true);
        expect(transfers.every((t) => t.amount > 0 && t.fromId !== t.toId)).toBe(true);
      }),
    );
  });

  it("uses the fewest transfers possible", () => {
    fc.assert(
      fc.property(balancesOf(7), (balances) => {
        expect(minimalTransfers(balances)).toHaveLength(
          fewestTransfersBySearch([...balances.values()]),
        );
      }),
      { numRuns: 300 },
    );
  });

  it("gives the same answer whatever order the balances arrive in", () => {
    fc.assert(
      fc.property(balancesOf(8), (balances) => {
        const reversed = new Map([...balances].reverse());
        expect(minimalTransfers(reversed)).toEqual(minimalTransfers(balances));
      }),
    );
  });

  it("still settles trips too large for the exact search", () => {
    const n = EXACT_SEARCH_LIMIT + 6;
    const members = Array.from({ length: n }, (_, i) => `m${String(i).padStart(2, "0")}`);
    const balances = computeBalances(
      members.map((payerId, i) => expense(10_007 * (i + 1), payerId, members)),
      [],
    );
    const transfers = minimalTransfers(balances);
    expect(apply(balances, transfers).every((v) => v === 0)).toBe(true);
    expect(transfers.length).toBeLessThan(n);
  });

  it("refuses balances that do not sum to zero", () => {
    expect(() => minimalTransfers(new Map([["a", 5]]))).toThrow(RangeError);
  });
});

describe("spendingByMember", () => {
  it("adds up what each person paid and what they used", () => {
    const spending = spendingByMember([
      {
        payerId: "a",
        amount: 100,
        shares: [
          { memberId: "a", amount: 40 },
          { memberId: "b", amount: 60 },
        ],
      },
      { payerId: "b", amount: 30, shares: [{ memberId: "a", amount: 30 }] },
    ]);
    expect(spending.get("a")).toEqual({ paid: 100, share: 70 });
    expect(spending.get("b")).toEqual({ paid: 30, share: 60 });
  });
});
