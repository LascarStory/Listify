import { sql } from "drizzle-orm";
import {
  bigint,
  bigserial,
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import type { SplitSpec } from "@/trip/commands";

const at = (name: string) => timestamp(name, { withTimezone: true });
const createdAt = () => at("created_at").notNull().defaultNow();
const money = (name: string) => bigint(name, { mode: "number" });

/* Accounts. These four tables follow Better Auth's core schema. */

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  createdAt: createdAt(),
  updatedAt: at("updated_at").notNull().defaultNow(),
});

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    token: text("token").notNull().unique(),
    expiresAt: at("expires_at").notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    createdAt: createdAt(),
    updatedAt: at("updated_at").notNull().defaultNow(),
  },
  (t) => [index("session_user_idx").on(t.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    accessTokenExpiresAt: at("access_token_expires_at"),
    refreshTokenExpiresAt: at("refresh_token_expires_at"),
    scope: text("scope"),
    idToken: text("id_token"),
    password: text("password"),
    createdAt: createdAt(),
    updatedAt: at("updated_at").notNull().defaultNow(),
  },
  (t) => [index("account_user_idx").on(t.userId)],
);

export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: at("expires_at").notNull(),
    createdAt: createdAt(),
    updatedAt: at("updated_at").notNull().defaultNow(),
  },
  (t) => [index("verification_identifier_idx").on(t.identifier)],
);

/* Trips. Amounts are whole minor units of the trip's currency. */

export const trip = pgTable("trip", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  startDate: date("start_date", { mode: "string" }),
  endDate: date("end_date", { mode: "string" }),
  currency: text("currency").notNull(),
  /** Anyone holding this token can join. The owner can replace it. */
  shareToken: text("share_token").notNull().unique(),
  version: integer("version").notNull().default(0),
  createdAt: createdAt(),
});

export const member = pgTable(
  "member",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tripId: uuid("trip_id")
      .notNull()
      .references(() => trip.id, { onDelete: "cascade" }),
    nickname: text("nickname").notNull(),
    role: text("role", { enum: ["owner", "member"] }).notNull(),
    /** Set for members with an account. Guests are known by their devices. */
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    joinedAt: at("joined_at").notNull().defaultNow(),
    /** Removed members keep their place in past expenses but can no longer act. */
    removedAt: at("removed_at"),
  },
  (t) => [
    uniqueIndex("member_nickname_idx")
      .on(t.tripId, sql`lower(${t.nickname})`)
      .where(sql`${t.removedAt} is null`),
    uniqueIndex("member_user_idx")
      .on(t.tripId, t.userId)
      .where(sql`${t.removedAt} is null`),
    index("member_user_lookup_idx").on(t.userId),
  ],
);

/** A browser a guest has joined from. Its cookie holds the secret; we keep the hash. */
export const device = pgTable(
  "device",
  {
    secretHash: text("secret_hash").primaryKey(),
    memberId: uuid("member_id")
      .notNull()
      .references(() => member.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [index("device_member_idx").on(t.memberId)],
);

/** A one-time link that lets a guest continue on another device. */
export const recovery = pgTable("recovery", {
  tokenHash: text("token_hash").primaryKey(),
  memberId: uuid("member_id")
    .notNull()
    .references(() => member.id, { onDelete: "cascade" }),
  expiresAt: at("expires_at").notNull(),
});

export const item = pgTable(
  "item",
  {
    id: uuid("id").primaryKey(),
    tripId: uuid("trip_id")
      .notNull()
      .references(() => trip.id, { onDelete: "cascade" }),
    text: text("text").notNull(),
    date: date("date", { mode: "string" }),
    kind: text("kind", { enum: ["each", "one"] }).notNull(),
    assigneeId: uuid("assignee_id").references(() => member.id, { onDelete: "set null" }),
    position: bigserial("position", { mode: "number" }),
    createdBy: uuid("created_by").references(() => member.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [index("item_trip_idx").on(t.tripId)],
);

export const itemCheck = pgTable(
  "item_check",
  {
    itemId: uuid("item_id")
      .notNull()
      .references(() => item.id, { onDelete: "cascade" }),
    memberId: uuid("member_id")
      .notNull()
      .references(() => member.id, { onDelete: "cascade" }),
    checkedAt: at("checked_at").notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.itemId, t.memberId] })],
);

/** One entry in the trip's schedule. */
export const plan = pgTable(
  "plan",
  {
    id: uuid("id").primaryKey(),
    tripId: uuid("trip_id")
      .notNull()
      .references(() => trip.id, { onDelete: "cascade" }),
    date: date("date", { mode: "string" }).notNull(),
    /** "14:30", local to wherever the trip is. */
    time: text("time"),
    title: text("title").notNull(),
    place: text("place"),
    note: text("note"),
    createdBy: uuid("created_by").references(() => member.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [index("plan_trip_idx").on(t.tripId)],
);

export const expense = pgTable(
  "expense",
  {
    id: uuid("id").primaryKey(),
    tripId: uuid("trip_id")
      .notNull()
      .references(() => trip.id, { onDelete: "cascade" }),
    label: text("label").notNull(),
    amount: money("amount").notNull(),
    payerId: uuid("payer_id")
      .notNull()
      .references(() => member.id),
    spentOn: date("spent_on", { mode: "string" }),
    /** How the payer asked to split it. `expense_share` holds the result. */
    split: jsonb("split").$type<SplitSpec>().notNull(),
    createdBy: uuid("created_by").references(() => member.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [
    index("expense_trip_idx").on(t.tripId),
    check("expense_amount_positive", sql`${t.amount} > 0`),
  ],
);

export const expenseShare = pgTable(
  "expense_share",
  {
    expenseId: uuid("expense_id")
      .notNull()
      .references(() => expense.id, { onDelete: "cascade" }),
    memberId: uuid("member_id")
      .notNull()
      .references(() => member.id),
    amount: money("amount").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.expenseId, t.memberId] }),
    check("expense_share_not_negative", sql`${t.amount} >= 0`),
  ],
);

export const payment = pgTable(
  "payment",
  {
    id: uuid("id").primaryKey(),
    tripId: uuid("trip_id")
      .notNull()
      .references(() => trip.id, { onDelete: "cascade" }),
    fromId: uuid("from_id")
      .notNull()
      .references(() => member.id),
    toId: uuid("to_id")
      .notNull()
      .references(() => member.id),
    amount: money("amount").notNull(),
    status: text("status", { enum: ["sent", "confirmed"] }).notNull(),
    createdBy: uuid("created_by").references(() => member.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [
    index("payment_trip_idx").on(t.tripId),
    check("payment_amount_positive", sql`${t.amount} > 0`),
    check("payment_two_people", sql`${t.fromId} <> ${t.toId}`),
  ],
);

/** What happened in a trip, newest last. Shown to members as the activity feed. */
export const activity = pgTable(
  "activity",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    tripId: uuid("trip_id")
      .notNull()
      .references(() => trip.id, { onDelete: "cascade" }),
    memberId: uuid("member_id").references(() => member.id, { onDelete: "set null" }),
    type: text("type").notNull(),
    subject: text("subject"),
    at: at("at").notNull().defaultNow(),
  },
  (t) => [index("activity_trip_idx").on(t.tripId, t.id)],
);

/** Command ids already applied, so a retried request changes nothing. */
export const appliedCommand = pgTable("applied_command", {
  id: uuid("id").primaryKey(),
  tripId: uuid("trip_id")
    .notNull()
    .references(() => trip.id, { onDelete: "cascade" }),
  at: at("at").notNull().defaultNow(),
});
