import { describe, expect, it } from "vitest";

import { commandSchema, tripDetailsSchema } from "./commands";
import { IDS } from "./fixtures";

const plan = {
  type: "plan.add",
  id: IDS.plan,
  date: "2027-01-03",
  time: "09:05",
  title: " Ferry ",
  place: " ",
  note: null,
};

describe("commandSchema", () => {
  it("trims text and stores an empty optional field as null", () => {
    expect(commandSchema.parse(plan)).toMatchObject({ title: "Ferry", place: null, note: null });
    expect(commandSchema.parse({ ...plan, place: "Port" })).toMatchObject({ place: "Port" });
  });

  it.each([
    { time: "24:00" },
    { time: "9:05" },
    { date: "2027-02-30" },
    { title: " " },
    { note: "x".repeat(501) },
  ])("refuses a plan with %j", (change) => {
    expect(commandSchema.safeParse({ ...plan, ...change }).success).toBe(false);
  });

  it("accepts an expense queued before expenses had a date", () => {
    const parsed = commandSchema.parse({
      type: "expense.add",
      id: IDS.expense,
      label: "Hotel",
      amount: 100,
      payerId: IDS.ann,
      split: { mode: "equal", memberIds: [IDS.ann] },
    });
    expect(parsed).toMatchObject({ spentOn: null });
  });
});

it("refuses a trip that ends before it starts", () => {
  const trip = { name: "Jeju", startDate: "2027-01-05", endDate: "2027-01-03" };
  expect(tripDetailsSchema.safeParse(trip).success).toBe(false);
  expect(tripDetailsSchema.safeParse({ ...trip, startDate: null }).success).toBe(true);
});
