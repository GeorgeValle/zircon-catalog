import type { CatalogPrice } from "./contracts.js";

export function currencyFormatter(currency: string, locale?: string) {
  return new Intl.NumberFormat(locale, { style: "currency", currency });
}

export function currencyPrecision(formatter: Intl.NumberFormat) {
  return formatter.resolvedOptions().maximumFractionDigits ?? 2;
}

export function formatCatalogPrice(
  { amountMinor, currency }: CatalogPrice,
  locale?: string,
): string {
  const formatter = currencyFormatter(currency, locale);
  return formatter.format(
    `${amountMinor}e-${currencyPrecision(formatter)}` as `${number}`,
  );
}
