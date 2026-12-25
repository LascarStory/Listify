import { describe, expect, it } from "vitest";

import { dayNumber, daysBetween, localDay } from "./calendar";

describe("daysBetween", () => {
  it("lists every day, across a month end", () => {
    expect(daysBetween("2027-01-30", "2027-02-01")).toEqual([
      "2027-01-30",
      "2027-01-31",
      "2027-02-01",
    ]);
  });

  it.each([
    [null, "2027-01-01"],
    ["2027-01-01", null],
    ["2027-01-02", "2027-01-01"],
    ["2027-01-01", "2027-03-01"],
  ])("lists nothing from %s to %s", (start, end) => {
    expect(daysBetween(start, end)).toEqual([]);
  });
});

describe("dayNumber", () => {
  const trip = { startDate: "2027-01-03", endDate: "2027-01-05" };
  it.each([
    ["2027-01-02", null],
    ["2027-01-03", 1],
    ["2027-01-05", 3],
    ["2027-01-06", null],
  ])("numbers %s as %s", (day, expected) => {
    expect(dayNumber(day, trip)).toBe(expected);
  });

  it("has no numbers without a start date, and no upper limit without an end date", () => {
    expect(dayNumber("2027-01-03", { startDate: null, endDate: null })).toBeNull();
    expect(dayNumber("2027-01-12", { startDate: "2027-01-03", endDate: null })).toBe(10);
  });
});

it("reads the local calendar day", () => {
  expect(localDay(new Date(2027, 0, 3, 23, 59))).toBe("2027-01-03");
});
