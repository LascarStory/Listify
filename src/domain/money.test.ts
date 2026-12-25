import { describe, expect, it } from "vitest";

import { addMoney, amountToInput, formatMoney, money, parseAmount } from "./money";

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

describe("parseAmount", () => {
  it("reads whole and decimal amounts as minor units", () => {
    expect(parseAmount("12,000", "KRW")).toBe(12000);
    expect(parseAmount(" 12.5 ", "USD")).toBe(1250);
    expect(parseAmount("12", "EUR")).toBe(1200);
  });

  it.each([
    ["", "KRW"],
    ["0", "KRW"],
    ["-5", "KRW"],
    ["12.5", "KRW"],
    ["1.234", "USD"],
    ["1e3", "USD"],
    ["abc", "USD"],
    ["99999999999999999999", "KRW"],
  ] as const)("rejects %j in %s", (text, currency) => {
    expect(parseAmount(text, currency)).toBeNull();
  });
});

describe("amountToInput", () => {
  it("round-trips through parseAmount", () => {
    expect(amountToInput(1250, "USD")).toBe("12.50");
    expect(amountToInput(12000, "KRW")).toBe("12000");
    expect(parseAmount(amountToInput(1205, "EUR"), "EUR")).toBe(1205);
  });
});
