import type {
  CatalogImage,
  CatalogPrice,
  CatalogResult,
  ProductDraft,
} from "./contracts.js";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parsePrice(value: unknown): CatalogPrice | undefined {
  if (!isRecord(value)) return;

  const { amountMinor, currency } = value;
  if (
    typeof amountMinor !== "number" ||
    !Number.isSafeInteger(amountMinor) ||
    amountMinor < 0 ||
    typeof currency !== "string" ||
    !/^[A-Z]{3}$/.test(currency)
  ) {
    return;
  }

  return { amountMinor, currency };
}

export function isImageSource(src: string): boolean {
  if (
    /[\s\\]/.test(src) ||
    [...src].some((character) => character.charCodeAt(0) < 32)
  ) {
    return false;
  }

  if (src.startsWith("/")) return !src.startsWith("//");
  if (!/^https?:\/\//i.test(src)) return false;

  try {
    const url = new URL(src);
    return url.username === "" && url.password === "";
  } catch {
    return false;
  }
}

function parseImage(value: unknown): CatalogImage | undefined {
  if (!isRecord(value)) return;

  const { kind, src, alt, assetId } = value;
  if (
    typeof src !== "string" ||
    !isImageSource(src) ||
    typeof alt !== "string"
  ) {
    return;
  }

  if (kind === "linked") return { kind, src, alt };
  if (kind === "stored" && typeof assetId === "string" && assetId.trim()) {
    return { kind, src, alt, assetId };
  }
}

export function parseProductDraft(value: unknown): CatalogResult<ProductDraft> {
  if (!isRecord(value)) {
    return { ok: false, error: { code: "INVALID_INPUT" } };
  }

  const { title, description, price: rawPrice, image: rawImage } = value;
  if (typeof title !== "string" || !title.trim()) {
    return { ok: false, error: { code: "INVALID_INPUT", field: "title" } };
  }
  if (typeof description !== "string") {
    return {
      ok: false,
      error: { code: "INVALID_INPUT", field: "description" },
    };
  }

  const price = parsePrice(rawPrice);
  if (!price) {
    return { ok: false, error: { code: "INVALID_INPUT", field: "price" } };
  }

  const draft = { title: title.trim(), description, price };
  if (rawImage === undefined) return { ok: true, value: draft };

  const image = parseImage(rawImage);
  if (!image) {
    return { ok: false, error: { code: "INVALID_INPUT", field: "image" } };
  }

  return { ok: true, value: { ...draft, image } };
}
