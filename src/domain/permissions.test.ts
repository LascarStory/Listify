import { describe, expect, it } from "vitest";

import { can, confirmsOnRecord, type Action } from "./permissions";

const owner = { memberId: "owner", role: "owner" } as const;
const member = { memberId: "me", role: "member" } as const;

describe("can", () => {
  it("lets the owner do everything", () => {
    expect(can(owner, "trip.delete")).toBe(true);
    expect(can(owner, "expense.delete", { createdBy: "someone" })).toBe(true);
    expect(can(owner, "payment.confirm", { memberIds: ["a", "b"] })).toBe(true);
  });

  it.each<Action>(["trip.update", "trip.delete", "link.rotate"])(
    "keeps %s for the owner",
    (action) => {
      expect(can(member, action, { createdBy: "me", memberIds: ["me"] })).toBe(false);
    },
  );

  it.each<Action>(["item.add", "item.update", "plan.add", "plan.update", "expense.add"])(
    "lets any member %s",
    (action) => {
      expect(can(member, action)).toBe(true);
    },
  );

  it("lets members change only what they created or paid for", () => {
    expect(can(member, "expense.update", { createdBy: "me" })).toBe(true);
    expect(can(member, "expense.delete", { createdBy: "other", memberIds: ["me"] })).toBe(true);
    expect(can(member, "expense.delete", { createdBy: "other", memberIds: ["other"] })).toBe(false);
    expect(can(member, "item.delete", { createdBy: null })).toBe(false);
  });

  it("lets members rename only themselves", () => {
    expect(can(member, "member.rename", { memberIds: ["me"] })).toBe(true);
    expect(can(member, "member.rename", { memberIds: ["other"] })).toBe(false);
  });

  it("lets members leave, but not remove others", () => {
    expect(can(member, "member.remove", { memberIds: ["me"] })).toBe(true);
    expect(can(member, "member.remove", { memberIds: ["other"] })).toBe(false);
  });

  it("lets only the people in a payment record or confirm it", () => {
    expect(can(member, "payment.record", { memberIds: ["me", "other"] })).toBe(true);
    expect(can(member, "payment.record", { memberIds: ["a", "b"] })).toBe(false);
    expect(can(member, "payment.confirm", { memberIds: ["me"] })).toBe(true);
    expect(can(member, "payment.confirm", { memberIds: ["other"] })).toBe(false);
    expect(can(member, "payment.confirm")).toBe(false);
  });
});

describe("confirmsOnRecord", () => {
  it.each([
    ["the receiver", member, "other", "me", true],
    ["the sender", member, "me", "other", false],
    ["the owner, for two others", owner, "a", "b", true],
    ["the owner, about money they sent", owner, "owner", "b", false],
    ["the owner, about money they got", owner, "a", "owner", true],
  ] as const)("knows what %s can vouch for", (_who, actor, fromId, toId, expected) => {
    expect(confirmsOnRecord(actor, { fromId, toId })).toBe(expected);
  });
});
