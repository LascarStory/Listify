export type Role = "owner" | "member";
export type Actor = { memberId: string; role: Role };

/** Who a thing belongs to. Omit the fields that do not apply to it. */
export type Subject = { createdBy?: string | null; memberIds?: readonly string[] };

export type Action =
  | "trip.update"
  | "trip.delete"
  | "link.rotate"
  | "member.rename"
  | "member.remove"
  | "item.add"
  | "item.update"
  | "item.delete"
  | "expense.add"
  | "expense.update"
  | "expense.delete"
  | "payment.record"
  | "payment.confirm"
  | "payment.delete";

type Rule = "owner" | "anyone" | "creator" | "involved";

/**
 * - owner: the trip owner only.
 * - anyone: every member of the trip.
 * - creator: whoever created it. `memberIds` also counts (e.g. the payer of an expense).
 * - involved: a member named in `memberIds`.
 * The owner passes every rule.
 */
const RULES: Record<Action, Rule> = {
  "trip.update": "owner",
  "trip.delete": "owner",
  "link.rotate": "owner",
  "member.rename": "involved",
  "member.remove": "owner",
  "item.add": "anyone",
  "item.update": "creator",
  "item.delete": "creator",
  "expense.add": "anyone",
  "expense.update": "creator",
  "expense.delete": "creator",
  "payment.record": "involved",
  "payment.confirm": "involved",
  "payment.delete": "creator",
};

export function can(actor: Actor, action: Action, subject: Subject = {}): boolean {
  if (actor.role === "owner") return true;

  const involved = subject.memberIds?.includes(actor.memberId) ?? false;
  switch (RULES[action]) {
    case "owner":
      return false;
    case "anyone":
      return true;
    case "creator":
      return subject.createdBy === actor.memberId || involved;
    case "involved":
      return involved;
  }
}
