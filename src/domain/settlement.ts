import type { Share } from "./split";

export type SettledExpense = { payerId: string; amount: number; shares: readonly Share[] };
export type Transfer = { fromId: string; toId: string; amount: number };

/**
 * Net position per member. Positive means the group owes them money, negative
 * means they owe the group. The values always add up to zero.
 */
export function computeBalances(
  expenses: readonly SettledExpense[],
  payments: readonly Transfer[],
): Map<string, number> {
  const balances = new Map<string, number>();
  const add = (memberId: string, delta: number) =>
    balances.set(memberId, (balances.get(memberId) ?? 0) + delta);

  for (const expense of expenses) {
    add(expense.payerId, expense.amount);
    for (const share of expense.shares) add(share.memberId, -share.amount);
  }
  for (const payment of payments) {
    add(payment.fromId, payment.amount);
    add(payment.toId, -payment.amount);
  }
  return balances;
}

export type Spending = { paid: number; share: number };

/** What each member paid up front and what their part of the costs is: the "why" behind a balance. */
export function spendingByMember(expenses: readonly SettledExpense[]): Map<string, Spending> {
  const result = new Map<string, Spending>();
  const of = (memberId: string) => {
    let entry = result.get(memberId);
    if (!entry) result.set(memberId, (entry = { paid: 0, share: 0 }));
    return entry;
  };
  for (const expense of expenses) {
    of(expense.payerId).paid += expense.amount;
    for (const share of expense.shares) of(share.memberId).share += share.amount;
  }
  return result;
}

/** Above this many unsettled members the exact search is too slow, so we approximate. */
export const EXACT_SEARCH_LIMIT = 14;

type Open = { memberId: string; balance: number };

/**
 * The fewest transfers that bring every balance to zero.
 *
 * A group of k members whose balances cancel out needs at most k - 1
 * transfers, so the fewest transfers overall come from splitting the members
 * into as many such groups as possible. Up to EXACT_SEARCH_LIMIT members that
 * split is found exactly; larger trips fall back to one group (n - 1 at most).
 */
export function minimalTransfers(balances: ReadonlyMap<string, number>): Transfer[] {
  const open: Open[] = [...balances]
    .filter(([, balance]) => balance !== 0)
    .map(([memberId, balance]) => ({ memberId, balance }))
    .sort((a, b) => (a.memberId < b.memberId ? -1 : 1));

  if (open.reduce((sum, member) => sum + member.balance, 0) !== 0) {
    throw new RangeError("Balances must add up to zero");
  }

  const groups = open.length <= EXACT_SEARCH_LIMIT ? cancellingGroups(open) : [open];
  return groups.flatMap(settleGroup);
}

/** Splits members into the largest possible number of groups that each sum to zero. */
function cancellingGroups(open: readonly Open[]): Open[][] {
  const n = open.length;
  const size = 1 << n;
  const sum = new Float64Array(size);
  // best[mask]: most zero-sum groups that fit inside mask.
  const best = new Uint8Array(size);
  // previous[mask]: the member removed from mask on the best path.
  const previous = new Int8Array(size);

  for (let mask = 1; mask < size; mask++) {
    const lowest = 31 - Math.clz32(mask & -mask);
    sum[mask] = sum[mask & (mask - 1)]! + open[lowest]!.balance;

    let bestCount = -1;
    for (let i = 0; i < n; i++) {
      if (!(mask & (1 << i))) continue;
      const count = best[mask ^ (1 << i)]!;
      if (count > bestCount) {
        bestCount = count;
        previous[mask] = i;
      }
    }
    best[mask] = bestCount + (sum[mask] === 0 ? 1 : 0);
  }

  // Walk the best path back from "everyone". Each time the remaining set sums
  // to zero, the members removed since the last such point form one group.
  const groups: Open[][] = [];
  let group: Open[] = [];
  for (let mask = size - 1; mask > 0; mask ^= 1 << previous[mask]!) {
    if (sum[mask] === 0 && group.length > 0) {
      groups.push(group);
      group = [];
    }
    group.push(open[previous[mask]!]!);
  }
  if (group.length > 0) groups.push(group);
  return groups;
}

/** Settles one zero-sum group by always pairing the largest debt with the largest credit. */
function settleGroup(group: readonly Open[]): Transfer[] {
  const bySize = (a: Open, b: Open) => b.balance - a.balance || (a.memberId < b.memberId ? -1 : 1);
  const creditors = group.filter((m) => m.balance > 0).map((m) => ({ ...m }));
  const debtors = group
    .filter((m) => m.balance < 0)
    .map((m) => ({ memberId: m.memberId, balance: -m.balance }));

  const transfers: Transfer[] = [];
  while (creditors.length > 0 && debtors.length > 0) {
    creditors.sort(bySize);
    debtors.sort(bySize);
    const creditor = creditors[0]!;
    const debtor = debtors[0]!;
    const amount = Math.min(creditor.balance, debtor.balance);
    transfers.push({ fromId: debtor.memberId, toId: creditor.memberId, amount });
    creditor.balance -= amount;
    debtor.balance -= amount;
    if (creditor.balance === 0) creditors.shift();
    if (debtor.balance === 0) debtors.shift();
  }
  return transfers;
}
