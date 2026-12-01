import { ProductCard, type ProductCardProps } from "./ProductCard.js";
import type { CatalogProduct } from "./contracts.js";
import styles from "./catalog.module.css";

export interface ProductGridProps extends Omit<
  ProductCardProps,
  "product" | "detailHref"
> {
  products: readonly CatalogProduct[];
  getDetailHref?: (product: CatalogProduct) => string | undefined;
  emptyMessage?: string;
}

export function ProductGrid({
  products,
  getDetailHref,
  emptyMessage = "No hay productos.",
  className,
  style,
  variant = "standard",
  ...cardProps
}: ProductGridProps) {
  if (products.length === 0) {
    return (
      <p className={className} style={style}>
        {emptyMessage}
      </p>
    );
  }

  return (
    <ul
      className={className ? `${styles.grid} ${className}` : styles.grid}
      style={style}
      data-variant={variant}
      role="list"
    >
      {products.map((product) => (
        <li key={product.id}>
          <ProductCard
            {...cardProps}
            product={product}
            variant={variant}
            detailHref={getDetailHref?.(product)}
          />
        </li>
      ))}
    </ul>
  );
}
