/**
 * Splits an expense into one whole amount per member. The parts always add up
 * to the total exactly: leftover minor units go to members by a fixed rule, so
 * the same input gives the same result on every device.
 */
export const MAX_AMOUNT = 100_000_000_000;
export const MAX_WEIGHT = 1000;

export type SplitInput =
  | { mode: "equal"; memberIds: readonly string[] }
  | { mode: "weights"; weights: readonly { memberId: string; weight: number }[] }
  | { mode: "exact"; amounts: readonly { memberId: string; amount: number }[] };

export type Share = { memberId: string; amount: number };

export type SplitErrorCode =
  | "invalid_total"
  | "no_members"
  | "duplicate_member"
  | "invalid_weight"
  | "invalid_amount"
  | "sum_mismatch";

export class SplitError extends Error {
  constructor(readonly code: SplitErrorCode) {
    super(code);
    this.name = "SplitError";
  }
}

export function splitAmount(total: number, input: SplitInput): Share[] {
  if (!Number.isSafeInteger(total) || total <= 0 || total > MAX_AMOUNT) {
    throw new SplitError("invalid_total");
  }

  switch (input.mode) {
    case "equal":
      return byWeights(
        total,
        input.memberIds.map((memberId) => ({ memberId, weight: 1 })),
      );
    case "weights":
      return byWeights(total, input.weights);
    case "exact":
      return exact(total, input.amounts);
  }
}

function assertDistinct(memberIds: readonly string[]) {
  if (memberIds.length === 0) throw new SplitError("no_members");
  if (new Set(memberIds).size !== memberIds.length) throw new SplitError("duplicate_member");
}

/** Largest remainder method. Ties go to whoever comes first in the input. */
function byWeights(
  total: number,
  weights: readonly { memberId: string; weight: number }[],
): Share[] {
  assertDistinct(weights.map((w) => w.memberId));
  for (const { weight } of weights) {
    if (!Number.isInteger(weight) || weight < 1 || weight > MAX_WEIGHT) {
      throw new SplitError("invalid_weight");
    }
  }

  // total * weight stays below 2^53 because of MAX_AMOUNT and MAX_WEIGHT.
  const weightSum = weights.reduce((sum, w) => sum + w.weight, 0);
  const parts = weights.map(({ memberId, weight }, index) => ({
    memberId,
    index,
    amount: Math.floor((total * weight) / weightSum),
    remainder: (total * weight) % weightSum,
  }));

  let leftover = total - parts.reduce((sum, part) => sum + part.amount, 0);
  const byRemainder = [...parts].sort((a, b) => b.remainder - a.remainder || a.index - b.index);
  for (const part of byRemainder) {
    if (leftover === 0) break;
    part.amount += 1;
    leftover -= 1;
  }

  return parts.map(({ memberId, amount }) => ({ memberId, amount }));
}

function exact(total: number, amounts: readonly { memberId: string; amount: number }[]): Share[] {
  assertDistinct(amounts.map((a) => a.memberId));
  let sum = 0;
  for (const { amount } of amounts) {
    if (!Number.isSafeInteger(amount) || amount < 0 || amount > MAX_AMOUNT) {
      throw new SplitError("invalid_amount");
    }
    sum += amount;
  }
  if (sum !== total) throw new SplitError("sum_mismatch");
  return amounts.map(({ memberId, amount }) => ({ memberId, amount }));
}
