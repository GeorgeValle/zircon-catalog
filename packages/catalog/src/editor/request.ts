import type { CatalogResult } from "../contracts.js";

export async function request<T>(
  operation: () => Promise<CatalogResult<T>>,
): Promise<CatalogResult<T>> {
  try {
    return await operation();
  } catch {
    return { ok: false, error: { code: "UNAVAILABLE" } };
  }
}
