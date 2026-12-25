import { z } from "zod";

import { ITEM_KINDS, MAX_ITEM_TEXT } from "@/domain/checklist";
import { CURRENCIES } from "@/domain/money";
import { MAX_AMOUNT, MAX_WEIGHT } from "@/domain/split";

// Zod speeds up validation by generating code, and tests for that with `new Function`.
// The content security policy forbids it, so skip the attempt (and the browser's violation report).
z.config({ jitless: true });

/**
 * Every change to a trip is one of these commands. The browser applies a
 * command to its own copy at once, queues it, and sends it to the server,
 * which checks permissions and applies it for everyone.
 */
export const LIMITS = {
  tripName: 80,
  nickname: 20,
  expenseLabel: 100,
  members: 50,
  items: 500,
  expenses: 500,
  payments: 1000,
  plans: 300,
  planTitle: 100,
  planPlace: 100,
  planNote: 500,
  itemsPerCommand: 100,
  draftPrompt: 300,
} as const;

const id = z.uuid();
const text = (max: number) => z.string().trim().normalize("NFC").min(1).max(max);
const date = z.iso.date().nullable();
const amount = z.number().int().min(1).max(MAX_AMOUNT);

export const nicknameSchema = text(LIMITS.nickname);
export const tripNameSchema = text(LIMITS.tripName);
export const currencySchema = z.enum(CURRENCIES);

export const tripDetailsSchema = z
  .object({ name: tripNameSchema, startDate: date, endDate: date })
  .refine((trip) => !trip.startDate || !trip.endDate || trip.startDate <= trip.endDate, {
    path: ["endDate"],
  });

const newItem = z.object({
  id,
  text: text(MAX_ITEM_TEXT),
  date,
  kind: z.enum(ITEM_KINDS),
});

const split = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("equal"), memberIds: z.array(id).min(1).max(LIMITS.members) }),
  z.object({
    mode: z.literal("weights"),
    weights: z
      .array(z.object({ memberId: id, weight: z.number().int().min(1).max(MAX_WEIGHT) }))
      .min(1)
      .max(LIMITS.members),
  }),
  z.object({
    mode: z.literal("exact"),
    amounts: z
      .array(z.object({ memberId: id, amount: z.number().int().min(0).max(MAX_AMOUNT) }))
      .min(1)
      .max(LIMITS.members),
  }),
]);

/** Text that may be left out. An empty field is stored as null. */
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .normalize("NFC")
    .max(max)
    .transform((value) => value || null)
    .nullable();

const planFields = {
  date: z.iso.date(),
  /** Local time where the trip is, as "14:30". Null when only the day is known. */
  time: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
    .nullable(),
  title: text(LIMITS.planTitle),
  place: optionalText(LIMITS.planPlace),
  note: optionalText(LIMITS.planNote),
};

const expenseFields = {
  label: text(LIMITS.expenseLabel),
  amount,
  payerId: id,
  /** The day the money was spent. */
  spentOn: date.default(null),
  split,
};

export const commandSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("trip.update"), details: tripDetailsSchema }),
  z.object({ type: z.literal("trip.delete") }),
  z.object({ type: z.literal("link.rotate") }),
  z.object({ type: z.literal("member.rename"), memberId: id, nickname: nicknameSchema }),
  z.object({ type: z.literal("member.remove"), memberId: id }),
  z.object({
    type: z.literal("item.add"),
    items: z.array(newItem).min(1).max(LIMITS.itemsPerCommand),
  }),
  z.object({
    type: z.literal("item.update"),
    itemId: id,
    text: text(MAX_ITEM_TEXT),
    date,
    kind: z.enum(ITEM_KINDS),
    assigneeId: id.nullable(),
  }),
  z.object({ type: z.literal("item.delete"), itemId: id }),
  z.object({ type: z.literal("item.check"), itemId: id, checked: z.boolean() }),
  z.object({ type: z.literal("plan.add"), id, ...planFields }),
  z.object({ type: z.literal("plan.update"), planId: id, ...planFields }),
  z.object({ type: z.literal("plan.delete"), planId: id }),
  z.object({ type: z.literal("expense.add"), id, ...expenseFields }),
  z.object({ type: z.literal("expense.update"), expenseId: id, ...expenseFields }),
  z.object({ type: z.literal("expense.delete"), expenseId: id }),
  z.object({ type: z.literal("payment.record"), id, fromId: id, toId: id, amount }),
  z.object({ type: z.literal("payment.confirm"), paymentId: id }),
  z.object({ type: z.literal("payment.delete"), paymentId: id }),
]);

export type Command = z.infer<typeof commandSchema>;
export type CommandType = Command["type"];
export type SplitSpec = z.infer<typeof split>;

/** `id` makes a command safe to send twice: the server applies it once. */
export const envelopeSchema = z.object({ id, command: commandSchema });
export type Envelope = z.infer<typeof envelopeSchema>;

/** Why the server turned a command down. These never succeed on retry. */
export const REJECTIONS = [
  "invalid",
  "forbidden",
  "not_found",
  "nickname_taken",
  "limit_reached",
  "split_invalid",
  "rate_limited",
] as const;
export type Rejection = (typeof REJECTIONS)[number];
