/**
 * Money is an integer count of a currency's smallest unit (1 KRW, 1 US cent).
 * Fractions never enter the domain, so sums are always exact.
 */
export const CURRENCIES = [
  "KRW",
  "USD",
  "JPY",
  "EUR",
  "GBP",
  "CNY",
  "TWD",
  "HKD",
  "THB",
  "VND",
  "SGD",
  "AUD",
  "CAD",
] as const;
export type Currency = (typeof CURRENCIES)[number];

export type Money = Readonly<{ amount: number; currency: Currency }>;

const FRACTION_DIGITS: Record<Currency, number> = {
  KRW: 0,
  USD: 2,
  JPY: 0,
  EUR: 2,
  GBP: 2,
  CNY: 2,
  TWD: 2,
  HKD: 2,
  THB: 2,
  VND: 0,
  SGD: 2,
  AUD: 2,
  CAD: 2,
};

export function money(amount: number, currency: Currency): Money {
  if (!Number.isSafeInteger(amount)) {
    throw new RangeError("Money amount must be a safe integer in minor units");
  }
  return { amount, currency };
}

export function addMoney(a: Money, b: Money): Money {
  if (a.currency !== b.currency) {
    throw new TypeError(`Cannot add ${b.currency} to ${a.currency}`);
  }
  return money(a.amount + b.amount, a.currency);
}

export function formatMoney({ amount, currency }: Money, locale: string): string {
  const digits = FRACTION_DIGITS[currency];
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(amount / 10 ** digits);
}

/**
 * Reads what a person typed ("12,000", "12.5") as minor units.
 * Returns null for anything that is not a positive amount the currency can hold.
 */
export function parseAmount(text: string, currency: Currency): number | null {
  const digits = FRACTION_DIGITS[currency];
  const match = /^(\d+)(?:\.(\d+))?$/.exec(text.replace(/[,\s]/g, ""));
  if (!match) return null;
  const fraction = match[2] ?? "";
  if (fraction.length > digits) return null;
  const amount = Number(match[1]! + fraction.padEnd(digits, "0"));
  return Number.isSafeInteger(amount) && amount > 0 ? amount : null;
}

/** The inverse of parseAmount, for pre-filling an input: 1250 USD -> "12.50". */
export function amountToInput(amount: number, currency: Currency): string {
  const digits = FRACTION_DIGITS[currency];
  return (amount / 10 ** digits).toFixed(digits);
}
