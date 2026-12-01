import { httpCatalog } from "./playground-http";
import type {
  CatalogProduct,
  CatalogResult,
} from "../packages/catalog/src/index";
import { useEffect, useRef, useState, type MouseEvent } from "react";
import {
  CatalogEditor,
  type CatalogChange,
} from "../packages/catalog/src/editor";
import {
  createPlaygroundCatalog,
  type DemoFailure,
} from "./playground-catalog";
import {
  ProductCard,
  ProductGrid,
  type ProductVariant,
} from "../packages/catalog/src/catalog";
import { getProductHref, products as seed } from "./playground-products";
import styles from "./App.module.css";

const reference = import.meta.env.DEV && import.meta.env.MODE === "reference";

const variants: readonly ProductVariant[] = ["basic", "standard", "advanced"];

export function App({
  pathname: initialPath = window.location.pathname,
}: {
  pathname?: string;
}) {
  const [pathname, setPathname] = useState(initialPath);
  const [demo] = useState(createPlaygroundCatalog);
  const [products, setProducts] = useState<readonly CatalogProduct[]>(
    reference ? [] : seed,
  );
  const [listState, setListState] = useState<"loading" | "ready" | "error">(
    reference ? "loading" : "ready",
  );
  const [detailState, setDetailState] = useState<{
    path: string;
    result: CatalogResult<CatalogProduct>;
  }>();
  const [retry, setRetry] = useState(0);
  const generation = useRef(0);
  const detailPath = pathname.startsWith("/productos/");

  useEffect(() => {
    if (!reference) return;
    const requestGeneration = generation.current;
    let active = true;
    if (detailPath) {
      const id = pathname.slice("/productos/".length).replace(/\/$/, "");
      void httpCatalog.repository.getProduct(id).then((result) => {
        if (active && requestGeneration === generation.current)
          setDetailState({ path: pathname, result });
      });
    } else {
      void httpCatalog.repository.listProducts().then((result) => {
        if (!active || requestGeneration !== generation.current) return;
        if (result.ok) setProducts(result.value);
        setListState(result.ok ? "ready" : "error");
      });
    }
    return () => {
      active = false;
    };
  }, [detailPath, pathname, retry]);

  function retryRead() {
    if (detailPath) setDetailState(undefined);
    else setListState("loading");
    setRetry((value) => value + 1);
  }

  useEffect(() => {
    const back = () => {
      setDetailState(undefined);
      setPathname(window.location.pathname);
    };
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
    setDetailState(undefined);
    setPathname(href);
    window.scrollTo(0, 0);
  }

  function applyChange(change: CatalogChange) {
    generation.current += 1;
    if (reference && listState !== "ready") {
      retryRead();
      return;
    }
    setProducts((items) => {
      if (change.type === "deleted")
        return items.filter((item) => item.id !== change.id);
      if (!items.some((item) => item.id === change.product.id))
        return [...items, change.product];
      return items.map((item) =>
        item.id === change.product.id ? change.product : item,
      );
    });
  }

  if (detailPath) {
    const loaded =
      detailState?.path === pathname ? detailState.result : undefined;
    const cached = products.find(
      (item) => getProductHref(item) === pathname.replace(/\/$/, ""),
    );

    const product = reference
      ? loaded?.ok
        ? loaded.value
        : undefined
      : cached;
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
        ) : reference && !loaded ? (
          <p role="status">Cargando producto…</p>
        ) : reference && !loaded?.ok && loaded?.error.code !== "NOT_FOUND" ? (
          <div role="alert">
            <p>No se pudo cargar el producto.</p>
            <button onClick={retryRead}>Reintentar</button>
          </div>
        ) : (
          <h1>Producto no encontrado</h1>
        )}
      </main>
    );
  }

  return (
    <main className={styles.playground} onClick={navigate}>
      <h1>Zircon Catalog Playground</h1>
      {listState === "loading" && <p role="status">Cargando catálogo…</p>}
      {listState === "error" && (
        <div role="alert">
          <p>No se pudo cargar el catálogo.</p>
          <button onClick={retryRead}>Reintentar catálogo</button>
        </div>
      )}
      {listState === "ready" &&
        variants.map((variant) => (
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
        {reference ? (
          <p>Catálogo persistente local.</p>
        ) : (
          <>
            <p>
              Demo en memoria. Si recargás la página, se restauran los productos
              de ejemplo.
            </p>
            <details>
              <summary>Simular demoras y errores</summary>
              <label>
                Próxima operación
                <select
                  defaultValue=""
                  onChange={(event) => {
                    demo.failNext(
                      (event.target.value || undefined) as
                        DemoFailure | undefined,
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
          </>
        )}
        <CatalogEditor
          repository={reference ? httpCatalog.repository : demo.repository}
          prepareProduct={reference ? httpCatalog.prepareProduct : undefined}
          imageUploader={
            reference ? httpCatalog.imageUploader : demo.imageUploader
          }
          currencyOptions={["ARS", "JPY", "KWD"]}
          defaultCurrency="ARS"
          locale="es-AR"
          resolveImageSrc={demo.resolveImageSrc}
          onChange={applyChange}
          onListRefresh={(current) => {
            generation.current += 1;
            setProducts(current);
            setListState("ready");
          }}
        />
      </details>
    </main>
  );
}
