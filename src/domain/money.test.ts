import { describe, expect, it } from "vitest";

import { addMoney, formatMoney, money } from "./money";

describe("money", () => {
  it.each([0.5, Number.NaN, Number.POSITIVE_INFINITY, Number.MAX_SAFE_INTEGER + 1])(
    "rejects %s",
    (amount) => {
      expect(() => money(amount, "KRW")).toThrow(RangeError);
    },
  );
});

describe("addMoney", () => {
  it("adds amounts in the same currency", () => {
    expect(addMoney(money(1429, "KRW"), money(-429, "KRW"))).toEqual(money(1000, "KRW"));
  });

  it("refuses to mix currencies", () => {
    expect(() => addMoney(money(1, "KRW"), money(1, "USD"))).toThrow(TypeError);
  });

  it("refuses a sum too large to be exact", () => {
    const max = money(Number.MAX_SAFE_INTEGER, "KRW");
    expect(() => addMoney(max, money(1, "KRW"))).toThrow(RangeError);
  });
});

describe("formatMoney", () => {
  it("formats currencies with and without decimals", () => {
    expect(formatMoney(money(48000, "KRW"), "ko-KR")).toBe("₩48,000");
    expect(formatMoney(money(1205, "USD"), "en-US")).toBe("$12.05");
  });
});
