import * as fc from "fast-check";
import { describe, expect, it } from "vitest";

import { MAX_AMOUNT, MAX_WEIGHT, splitAmount, SplitError, type SplitErrorCode } from "./split";

const ids = (n: number) => Array.from({ length: n }, (_, i) => `m${i}`);
const amounts = (total: number, n: number) =>
  splitAmount(total, { mode: "equal", memberIds: ids(n) }).map((s) => s.amount);

function expectCode(run: () => unknown, code: SplitErrorCode) {
  expect(run).toThrow(SplitError);
  expect(run).toThrow(code);
}

describe("equal split", () => {
  it("gives leftover won to the first members, so the parts add up", () => {
    // The old app told six people to pay 1,429 and then asked one for 1,426.
    expect(amounts(10000, 7)).toEqual([1429, 1429, 1429, 1429, 1428, 1428, 1428]);
  });

  it("can leave members with nothing when there is less money than people", () => {
    expect(amounts(2, 3)).toEqual([1, 1, 0]);
  });

  it("always adds up and never differs by more than one unit", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: MAX_AMOUNT }),
        fc.integer({ min: 1, max: 30 }),
        (total, n) => {
          const parts = amounts(total, n);
          expect(parts.reduce((a, b) => a + b, 0)).toBe(total);
          expect(Math.max(...parts) - Math.min(...parts)).toBeLessThanOrEqual(1);
        },
      ),
    );
  });
});

describe("weighted split", () => {
  it("splits in proportion", () => {
    const shares = splitAmount(9000, {
      mode: "weights",
      weights: [
        { memberId: "a", weight: 2 },
        { memberId: "b", weight: 1 },
      ],
    });
    expect(shares).toEqual([
      { memberId: "a", amount: 6000 },
      { memberId: "b", amount: 3000 },
    ]);
  });

  it("gives the leftover unit to the largest remainder", () => {
    const shares = splitAmount(10, {
      mode: "weights",
      weights: [
        { memberId: "a", weight: 3 },
        { memberId: "b", weight: 3 },
        { memberId: "c", weight: 1 },
      ],
    });
    // Exact parts are 4.29, 4.29 and 1.43, so the spare unit goes to c.
    expect(shares.map((s) => s.amount)).toEqual([4, 4, 2]);
  });

  it("breaks remainder ties in input order", () => {
    const shares = splitAmount(100, {
      mode: "weights",
      weights: [
        { memberId: "a", weight: 1 },
        { memberId: "b", weight: 1 },
        { memberId: "c", weight: 4 },
      ],
    });
    expect(shares.map((s) => s.amount)).toEqual([17, 17, 66]);
  });

  it("always adds up and stays within one unit of the exact proportion", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: MAX_AMOUNT }),
        fc.array(fc.integer({ min: 1, max: MAX_WEIGHT }), { minLength: 1, maxLength: 30 }),
        (total, weights) => {
          const shares = splitAmount(total, {
            mode: "weights",
            weights: weights.map((weight, i) => ({ memberId: `m${i}`, weight })),
          });
          const weightSum = weights.reduce((a, b) => a + b, 0);
          expect(shares.reduce((sum, s) => sum + s.amount, 0)).toBe(total);
          shares.forEach((share, i) => {
            const ideal = (total * weights[i]!) / weightSum;
            expect(Math.abs(share.amount - ideal)).toBeLessThan(1);
          });
        },
      ),
    );
  });

  it.each([0, 1.5, MAX_WEIGHT + 1])("rejects weight %s", (weight) => {
    expectCode(
      () => splitAmount(100, { mode: "weights", weights: [{ memberId: "a", weight }] }),
      "invalid_weight",
    );
  });
});

describe("exact split", () => {
  it("accepts amounts that add up, including zero for someone", () => {
    const input = [
      { memberId: "a", amount: 700 },
      { memberId: "b", amount: 0 },
      { memberId: "c", amount: 300 },
    ];
    expect(splitAmount(1000, { mode: "exact", amounts: input })).toEqual(input);
  });

  it("rejects amounts that do not add up", () => {
    expectCode(
      () => splitAmount(1000, { mode: "exact", amounts: [{ memberId: "a", amount: 999 }] }),
      "sum_mismatch",
    );
  });

  it.each([-1, 0.5, MAX_AMOUNT + 1])("rejects amount %s", (amount) => {
    expectCode(
      () => splitAmount(1000, { mode: "exact", amounts: [{ memberId: "a", amount }] }),
      "invalid_amount",
    );
  });
});

describe("any split", () => {
  it.each([0, -5, 1.5, MAX_AMOUNT + 1, Number.NaN])("rejects total %s", (total) => {
    expectCode(() => splitAmount(total, { mode: "equal", memberIds: ["a"] }), "invalid_total");
  });

  it("rejects an empty or repeated member list", () => {
    expectCode(() => splitAmount(100, { mode: "equal", memberIds: [] }), "no_members");
    expectCode(
      () => splitAmount(100, { mode: "equal", memberIds: ["a", "a"] }),
      "duplicate_member",
    );
  });
});
