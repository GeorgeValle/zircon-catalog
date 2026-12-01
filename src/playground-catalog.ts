import type {
  CatalogError,
  CatalogImage,
  CatalogImageUploader,
  CatalogProduct,
  CatalogRepository,
  CatalogResult,
  ProductDraft,
} from "../packages/catalog/src/index";
import { parseProductDraft } from "../packages/catalog/src/index";
import { products } from "./playground-products";

export type DemoFailure = "upload" | "save" | "lost-create" | "conflict";

function ok<T>(value: T): CatalogResult<T> {
  return { ok: true, value };
}

function fail<T>(
  code: CatalogError["code"],
  message?: string,
): CatalogResult<T> {
  return { ok: false, error: { code, message } };
}

export function createPlaygroundCatalog() {
  const records = new Map(products.map((product) => [product.id, product]));
  const assets = new Map<string, string>();
  let nextFailure: DemoFailure | undefined;
  let delay = 0;

  async function wait() {
    if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
  }

  function consume(failure: DemoFailure) {
    if (nextFailure !== failure) return false;
    nextFailure = undefined;
    return true;
  }

  function put(id: string, draft: ProductDraft) {
    const validated = parseProductDraft(draft);
    if (!validated.ok) return validated;
    const product = { ...validated.value, id };
    records.set(id, product);
    return ok(product);
  }

  const repository: CatalogRepository = {
    async listProducts() {
      return ok([...records.values()]);
    },
    async getProduct(id) {
      const product = records.get(id);
      return product ? ok(product) : fail("NOT_FOUND");
    },
    async createProduct(draft) {
      await wait();
      if (consume("save"))
        return fail(
          "INVALID_INPUT",
          "La demo rechazó el guardado. Podés reintentar.",
        );
      const result = put(crypto.randomUUID(), draft);
      return result.ok && consume("lost-create") ? fail("UNAVAILABLE") : result;
    },
    async updateProduct(id, draft) {
      await wait();
      const current = records.get(id);
      if (!current) return fail("NOT_FOUND");
      if (consume("save"))
        return fail(
          "INVALID_INPUT",
          "La demo rechazó el guardado. Podés reintentar.",
        );
      if (consume("conflict")) {
        records.set(id, {
          ...current,
          description: "Descripción actualizada en otra sesión simulada.",
        });
        return fail("CONFLICT");
      }
      return put(id, draft);
    },
    async deleteProduct(id) {
      await wait();
      return records.delete(id) ? ok(undefined) : fail("NOT_FOUND");
    },
  };

  const imageUploader: CatalogImageUploader = {
    async uploadImage({ file, alt }) {
      await wait();
      if (consume("upload"))
        return fail(
          "UNAVAILABLE",
          "La demo interrumpió la carga. Podés reintentar.",
        );
      const assetId = crypto.randomUUID();
      assets.set(assetId, URL.createObjectURL(file));
      return ok({
        kind: "stored",
        assetId,
        src: `/demo-assets/${assetId}`,
        alt,
      });
    },
  };

  function resolveImageSrc(image: CatalogImage) {
    return image.kind === "stored"
      ? (assets.get(image.assetId) ?? image.src)
      : image.src;
  }

  return {
    repository,
    imageUploader,
    resolveImageSrc,
    present(product: CatalogProduct): CatalogProduct {
      return product.image
        ? {
            ...product,
            image: { ...product.image, src: resolveImageSrc(product.image) },
          }
        : product;
    },
    failNext(failure: DemoFailure | undefined) {
      nextFailure = failure;
    },
    setDelay(value: number) {
      delay = value;
    },
    dispose() {
      for (const url of assets.values()) URL.revokeObjectURL(url);
      assets.clear();
    },
  };
}
