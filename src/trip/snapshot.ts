import type { ItemKind } from "@/domain/checklist";
import type { Currency } from "@/domain/money";
import type { Role } from "@/domain/permissions";

import type { CommandType, SplitSpec } from "./commands";

/** Everything one member needs to draw a trip. Sent whole; trips are small. */
export type Snapshot = {
  trip: {
    id: string;
    name: string;
    startDate: string | null;
    endDate: string | null;
    currency: Currency;
    /** Grows by one with every applied command. */
    version: number;
    /** Only the owner receives the share link token. */
    shareToken: string | null;
  };
  me: { memberId: string; role: Role; hasAccount: boolean };
  features: { aiDraft: boolean };
  members: Member[];
  items: Item[];
  plans: Plan[];
  expenses: Expense[];
  payments: Payment[];
  activity: Activity[];
};

export type Member = { id: string; nickname: string; role: Role; removed: boolean };

export type Item = {
  id: string;
  text: string;
  date: string | null;
  kind: ItemKind;
  assigneeId: string | null;
  createdBy: string | null;
  checkedBy: string[];
};

export type Plan = {
  id: string;
  date: string;
  time: string | null;
  title: string;
  place: string | null;
  note: string | null;
  createdBy: string | null;
};

export type Expense = {
  id: string;
  label: string;
  amount: number;
  payerId: string;
  spentOn: string | null;
  split: SplitSpec;
  shares: { memberId: string; amount: number }[];
  createdBy: string | null;
  createdAt: string;
};

export type Payment = {
  id: string;
  fromId: string;
  toId: string;
  amount: number;
  /** "sent" until the receiver (or the owner) confirms it arrived. */
  status: "sent" | "confirmed";
  createdBy: string | null;
  createdAt: string;
};

export type ActivityType = CommandType | "member.join" | "member.leave" | "item.add_many";

export type Activity = {
  id: string;
  memberId: string | null;
  type: ActivityType;
  /** A short label for the thing changed: an item's text, an expense's label. */
  subject: string | null;
  at: string;
};
