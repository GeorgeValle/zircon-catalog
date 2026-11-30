import type { CatalogPrice } from "./contracts";

export function formatCatalogPrice(
  { amountMinor, currency }: CatalogPrice,
  locale?: string,
): string {
  const formatter = new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
  });
  const { maximumFractionDigits } = formatter.resolvedOptions();
  return formatter.format(
    `${amountMinor}e-${maximumFractionDigits}` as `${number}`,
  );
}
