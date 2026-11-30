import { ProductCard, ProductGrid, type ProductVariant } from "./catalog/views";
import { getProductHref, products } from "./playground-products";
import styles from "./App.module.css";

const variants: readonly ProductVariant[] = ["basic", "standard", "advanced"];

export function App({
  pathname = window.location.pathname,
}: {
  pathname?: string;
}) {
  if (pathname.startsWith("/productos/")) {
    const product = products.find(
      (item) => getProductHref(item) === pathname.replace(/\/$/, ""),
    );

    return (
      <main className={styles.detail}>
        <a className={styles.back} href="/">
          Volver al catálogo
        </a>
        {product ? (
          <ProductCard
            product={product}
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
    <main className={styles.playground}>
      <h1>Zircon Catalog Playground</h1>
      {variants.map((variant) => (
        <section key={variant} aria-labelledby={`variant-${variant}`}>
          <h2 id={`variant-${variant}`}>{variant}</h2>
          <ProductGrid
            products={products}
            variant={variant}
            headingLevel={3}
            locale="es-AR"
            getDetailHref={getProductHref}
            showMoreLink={variant === "advanced"}
          />
        </section>
      ))}
    </main>
  );
}
