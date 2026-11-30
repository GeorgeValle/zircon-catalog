import { useEffect, useState, type MouseEvent } from "react";
import { CatalogEditor, type CatalogChange } from "./catalog/editor";
import {
  createPlaygroundCatalog,
  type DemoFailure,
} from "./playground-catalog";
import { ProductCard, ProductGrid, type ProductVariant } from "./catalog/views";
import { getProductHref, products as seed } from "./playground-products";
import styles from "./App.module.css";

const variants: readonly ProductVariant[] = ["basic", "standard", "advanced"];

export function App({
  pathname: initialPath = window.location.pathname,
}: {
  pathname?: string;
}) {
  const [pathname, setPathname] = useState(initialPath);
  const [demo] = useState(createPlaygroundCatalog);
  const [products, setProducts] = useState(seed);

  useEffect(() => {
    const back = () => setPathname(window.location.pathname);
    window.addEventListener("popstate", back);
    return () => {
      window.removeEventListener("popstate", back);
      demo.dispose();
    };
  }, [demo]);

  function navigate(event: MouseEvent<HTMLElement>) {
    if (
      event.button ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      event.defaultPrevented
    )
      return;
    if (!(event.target instanceof Element)) return;
    const href = event.target.closest("a")?.getAttribute("href");
    if (!href || (href !== "/" && !href.startsWith("/productos/"))) return;
    event.preventDefault();
    window.history.pushState(null, "", href);
    setPathname(href);
    window.scrollTo(0, 0);
  }

  function applyChange(change: CatalogChange) {
    setProducts((items) => {
      if (change.type === "deleted")
        return items.filter((item) => item.id !== change.id);
      if (change.type === "created") return [...items, change.product];
      return items.map((item) =>
        item.id === change.product.id ? change.product : item,
      );
    });
  }

  if (pathname.startsWith("/productos/")) {
    const product = products.find(
      (item) => getProductHref(item) === pathname.replace(/\/$/, ""),
    );

    return (
      <main className={styles.detail} onClick={navigate}>
        <a className={styles.back} href="/">
          Volver al catálogo
        </a>
        {product ? (
          <ProductCard
            product={demo.present(product)}
            locale="es-AR"
            variant="advanced"
            headingLevel={1}
          />
        ) : (
          <h1>Producto no encontrado</h1>
        )}
      </main>
    );
  }

  return (
    <main className={styles.playground} onClick={navigate}>
      <h1>Zircon Catalog Playground</h1>
      {variants.map((variant) => (
        <section key={variant} aria-labelledby={`variant-${variant}`}>
          <h2 id={`variant-${variant}`}>{variant}</h2>
          <ProductGrid
            products={products.map(demo.present)}
            variant={variant}
            headingLevel={3}
            locale="es-AR"
            getDetailHref={getProductHref}
            showMoreLink={variant === "advanced"}
          />
        </section>
      ))}
      <details className={styles.demo}>
        <summary>Administrar catálogo</summary>
        <p>
          Demo en memoria. Si recargás la página, se restauran los productos de
          ejemplo.
        </p>
        <details>
          <summary>Simular demoras y errores</summary>
          <label>
            Próxima operación
            <select
              defaultValue=""
              onChange={(event) => {
                demo.failNext(
                  (event.target.value || undefined) as DemoFailure | undefined,
                );
              }}
            >
              <option value="">Sin error</option>
              <option value="upload">Falla de subida</option>
              <option value="save">Guardado rechazado</option>
              <option value="lost-create">Alta sin confirmación</option>
              <option value="conflict">Conflicto de edición</option>
            </select>
          </label>
          <label>
            <input
              type="checkbox"
              onChange={(event) =>
                demo.setDelay(event.target.checked ? 500 : 0)
              }
            />{" "}
            Demora al guardar
          </label>
        </details>
        <CatalogEditor
          repository={demo.repository}
          imageUploader={demo.imageUploader}
          currencyOptions={["ARS", "JPY", "KWD"]}
          defaultCurrency="ARS"
          locale="es-AR"
          resolveImageSrc={demo.resolveImageSrc}
          onChange={applyChange}
          onListRefresh={setProducts}
        />
      </details>
    </main>
  );
}
