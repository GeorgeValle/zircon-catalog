import assert from "node:assert/strict";
import { parseProductDraft } from "@zircon-labs/catalog";
import type {
  CatalogError,
  CatalogImage,
  CatalogImageUpload,
  CatalogImageUploader,
  CatalogPrice,
  CatalogProduct,
  CatalogReader,
  CatalogRepository,
  CatalogResult,
  LinkedCatalogImage,
  ProductDraft,
  StoredCatalogImage,
} from "@zircon-labs/catalog";

export type PublicCatalogContracts = [
  CatalogError,
  CatalogImage,
  CatalogImageUpload,
  CatalogImageUploader,
  CatalogPrice,
  CatalogProduct,
  CatalogReader,
  CatalogRepository,
  CatalogResult<ProductDraft>,
  LinkedCatalogImage,
  StoredCatalogImage,
];

const draft: ProductDraft = {
  title: "Validación ESM",
  description: "Ejecutada en Node",
  price: { currency: "ARS", amountMinor: 1250 },
};
const result: CatalogResult<ProductDraft> = parseProductDraft(draft);
assert.deepEqual(result, { ok: true, value: draft });
assert.equal(
  parseProductDraft({ ...draft, price: { ...draft.price, amountMinor: 1.5 } })
    .ok,
  false,
);
