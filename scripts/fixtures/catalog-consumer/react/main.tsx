import { useState } from "react";
import { createRoot } from "react-dom/client";
import { parseProductDraft } from "@zircon-labs/catalog";
import type {
  CatalogImage,
  CatalogImageUploader,
  CatalogProduct,
  CatalogRepository,
  CatalogResult,
  ProductDraft,
} from "@zircon-labs/catalog";
import { ProductCard, ProductGrid } from "@zircon-labs/catalog/catalog";
import { CatalogEditor, type CatalogChange } from "@zircon-labs/catalog/editor";
import "@zircon-labs/primitives/styles.css";
import "@zircon-labs/catalog/styles.css";

const sample: CatalogProduct = {
  id: "sample",
  title: "Producto inicial",
  description: "Ejemplo del consumidor.",
  price: { currency: "ARS", amountMinor: 1100 },
};

const products = new Map([[sample.id, sample]]);
const assets = new Map<string, string>();
const notFound = { ok: false, error: { code: "NOT_FOUND" } } as const;

function store(id: string, draft: ProductDraft): CatalogResult<CatalogProduct> {
  const parsed = parseProductDraft(draft);
  if (!parsed.ok) return parsed;
  const product = { ...parsed.value, id };
  products.set(id, product);
  return { ok: true, value: product };
}

const repository: CatalogRepository = {
  async listProducts() {
    return { ok: true, value: [...products.values()] };
  },
  async getProduct(id) {
    const product = products.get(id);
    return product ? { ok: true, value: product } : notFound;
  },
  async createProduct(draft) {
    return store(crypto.randomUUID(), draft);
  },
  async updateProduct(id, draft) {
    return products.has(id) ? store(id, draft) : notFound;
  },
  async deleteProduct(id) {
    return products.delete(id) ? { ok: true, value: undefined } : notFound;
  },
};

const imageUploader: CatalogImageUploader = {
  async uploadImage({ file, alt }) {
    const assetId = crypto.randomUUID();
    assets.set(assetId, URL.createObjectURL(file));
    return {
      ok: true,
      value: { kind: "stored", assetId, src: `/fixture/${assetId}`, alt },
    };
  },
};

function resolveImageSrc(image: CatalogImage) {
  return image.kind === "stored"
    ? (assets.get(image.assetId) ?? image.src)
    : image.src;
}

export function App() {
  const [items, setItems] = useState([sample]);
  function onChange(change: CatalogChange) {
    setItems((current) => {
      if (change.type === "deleted")
        return current.filter((item) => item.id !== change.id);
      if (change.type === "created") return [...current, change.product];
      return current.map((item) =>
        item.id === change.product.id ? change.product : item,
      );
    });
  }

  return (
    <main>
      <section aria-label="Tarjeta individual">
        <ProductCard product={sample} locale="es-AR" />
      </section>
      <section aria-label="Grilla del consumidor">
        <ProductGrid
          products={items.map((product) =>
            product.image
              ? {
                  ...product,
                  image: {
                    ...product.image,
                    src: resolveImageSrc(product.image),
                  },
                }
              : product,
          )}
          locale="es-AR"
        />
      </section>
      <CatalogEditor
        repository={repository}
        imageUploader={imageUploader}
        currencyOptions={["ARS"]}
        defaultCurrency="ARS"
        locale="es-AR"
        onChange={onChange}
        onListRefresh={(next) => setItems([...next])}
        resolveImageSrc={resolveImageSrc}
      />
    </main>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
