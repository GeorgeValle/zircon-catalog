import { currencyFormatter, currencyPrecision } from "../format-price.js";
import type { CatalogPrice } from "../contracts.js";

export function parseAmount(
  text: string,
  currency: string,
): number | undefined {
  const match = /^(\d+)(?:[.,](\d+))?$/.exec(text.trim());
  if (!match) return;
  const digits = currencyPrecision(currencyFormatter(currency));
  const fraction = match[2] ?? "";
  if (fraction.length > digits) return;
  const amount = BigInt(match[1] + fraction.padEnd(digits, "0"));
  if (amount <= BigInt(Number.MAX_SAFE_INTEGER)) return Number(amount);
}

export function editableAmount({
  amountMinor,
  currency,
}: CatalogPrice): string {
  const digits = currencyPrecision(currencyFormatter(currency));
  if (!digits) return String(amountMinor);
  const value = String(amountMinor).padStart(digits + 1, "0");
  return `${value.slice(0, -digits)},${value.slice(-digits)}`;
}
