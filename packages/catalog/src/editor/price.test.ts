import { expect, test } from "vitest";
import { editableAmount, parseAmount } from "./price.js";

test.each([
  ["1200", "JPY", 1200],
  ["18500,50", "ARS", 1850050],
  ["2.375", "KWD", 2375],
  [" 0 ", "ARS", 0],
  ["9007199254740.991", "KWD", Number.MAX_SAFE_INTEGER],
] as const)("converts %s %s exactly", (input, currency, amount) => {
  expect(parseAmount(input, currency)).toBe(amount);
  expect(
    parseAmount(editableAmount({ amountMinor: amount, currency }), currency),
  ).toBe(amount);
});

test.each([
  "",
  "-1",
  "1e2",
  "1 234",
  "1.234,99",
  "1,002",
  "90071992547409.92",
  "1.",
])("rejects invalid or unsafe ARS input %s", (input) => {
  expect(parseAmount(input, "ARS")).toBeUndefined();
});

test("changing currency retains the text but applies the new precision", () => {
  expect(parseAmount("12,50", "ARS")).toBe(1250);
  expect(parseAmount("12,50", "JPY")).toBeUndefined();
});
