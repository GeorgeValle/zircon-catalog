import type {
  CatalogError,
  CatalogImageUploader,
  CatalogProduct,
  CatalogRepository,
  CatalogResult,
  ProductDraft,
  StoredCatalogImage,
} from "../packages/catalog/src/index";
import type { PreparedProduct } from "../packages/catalog/src/editor";

function unavailable<T>(): CatalogResult<T> {
  return {
    ok: false,
    error: {
      code: "UNAVAILABLE",
      message: "No se pudo confirmar la respuesta del servidor.",
    },
  };
}

async function send<T>(
  path: string,
  init?: RequestInit,
  read?: (response: Response) => Promise<T>,
): Promise<CatalogResult<T>> {
  try {
    const response = await fetch(`/api/catalog${path}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
      ...init,
    });
    if (response.ok) {
      return {
        ok: true,
        value: read ? await read(response) : await response.json(),
      };
    }
    const statuses: Record<number, CatalogError["code"]> = {
      400: "INVALID_INPUT",
      401: "FORBIDDEN",
      403: "FORBIDDEN",
      404: "NOT_FOUND",
      409: "CONFLICT",
      412: "CONFLICT",
      413: "INVALID_INPUT",
      415: "INVALID_INPUT",
      422: "INVALID_INPUT",
      428: "CONFLICT",
    };
    const code = statuses[response.status];
    if (!code) return unavailable();
    const detail = await response.json();
    // The Vite proxy and other intermediaries cannot be treated as a confirmed application rejection.
    if (detail?.code !== code) return unavailable();
    return {
      ok: false,
      error: { code, message: detail.message, field: detail.field },
    };
  } catch {
    return unavailable();
  }
}

const pathFor = (id: string) => `/products/${encodeURIComponent(id)}`;

function write(
  method: "POST" | "PUT",
  draft: ProductDraft,
  etag?: string,
): RequestInit {
  return {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(etag ? { "If-Match": etag } : {}),
    },
    body: JSON.stringify(draft),
  };
}

async function prepareProduct(
  id: string,
): Promise<CatalogResult<PreparedProduct>> {
  const path = pathFor(id);
  return send(path, undefined, async (response) => {
    const etag = response.headers.get("etag");
    const product: CatalogProduct = await response.json();
    if (!etag || product.id !== id)
      throw new Error("Versión de producto inválida");
    return {
      product,
      update: (draft) => send(path, write("PUT", draft, etag)),
      remove: () =>
        send(
          path,
          { method: "DELETE", headers: { "If-Match": etag } },
          async () => undefined,
        ),
    };
  });
}

const repository: CatalogRepository = {
  listProducts: () => send<readonly CatalogProduct[]>("/products"),
  getProduct: (id) => send<CatalogProduct>(pathFor(id)),
  createProduct: (draft) =>
    send<CatalogProduct>("/products", write("POST", draft)),
  // Generic callers can use these methods. The editor supplies prepareProduct to
  // pin the same response it uses for the draft or delete confirmation.
  async updateProduct(id, draft) {
    const prepared = await prepareProduct(id);
    return prepared.ok ? prepared.value.update(draft) : prepared;
  },
  async deleteProduct(id) {
    const prepared = await prepareProduct(id);
    return prepared.ok ? prepared.value.remove() : prepared;
  },
};

const imageUploader: CatalogImageUploader = {
  uploadImage({ file, fileName, alt }) {
    const body = new FormData();
    body.set("file", file, fileName);
    body.set("alt", alt);
    return send<StoredCatalogImage>("/images", { method: "POST", body });
  },
};

export const httpCatalog = { repository, imageUploader, prepareProduct };
