import { Card } from "@zircon-labs/primitives";
import { useState, type CSSProperties } from "react";
import type {
  CatalogImage,
  CatalogPrice,
  CatalogProduct,
} from "./contracts.js";
import { formatCatalogPrice } from "./format-price.js";
import styles from "./catalog.module.css";

export type ProductVariant = "basic" | "standard" | "advanced";

export interface ProductCardProps {
  product: CatalogProduct;
  variant?: ProductVariant;
  detailHref?: string;
  showMoreLink?: boolean;
  moreLabel?: string;
  locale?: string;
  formatPrice?: (price: CatalogPrice, locale?: string) => string;
  headingLevel?: 1 | 2 | 3 | 4 | 5 | 6;
  className?: string;
  style?: CSSProperties;
}

function ProductPhoto({ image }: { image?: CatalogImage }) {
  const [failed, setFailed] = useState(false);

  return image && !failed ? (
    <img
      src={image.src}
      alt={image.alt}
      loading="lazy"
      onError={() => setFailed(true)}
    />
  ) : (
    <span
      className={styles.placeholder}
      role={image?.alt ? "img" : undefined}
      aria-label={image?.alt || undefined}
    >
      <span aria-hidden={image?.alt ? true : undefined}>Sin foto</span>
    </span>
  );
}

export function ProductCard({
  product,
  variant = "standard",
  detailHref,
  showMoreLink = false,
  moreLabel = "Ver más",
  locale,
  formatPrice = formatCatalogPrice,
  headingLevel = 2,
  className,
  style,
}: ProductCardProps) {
  const Heading = `h${headingLevel}` as const;
  const photo = <ProductPhoto key={product.image?.src} image={product.image} />;

  return (
    <article className={className} style={style} data-variant={variant}>
      <Card padding="none" className={styles.card}>
        {detailHref && product.image ? (
          <a
            className={styles.media}
            href={detailHref}
            aria-label={product.title}
          >
            {photo}
          </a>
        ) : (
          <div className={styles.media}>{photo}</div>
        )}
        <div className={styles.content}>
          <Heading className={styles.title}>
            {detailHref ? (
              <a href={detailHref}>{product.title}</a>
            ) : (
              product.title
            )}
          </Heading>
          <p className={styles.description}>{product.description}</p>
          <p className={styles.price}>{formatPrice(product.price, locale)}</p>
          {detailHref && showMoreLink ? (
            <a
              className={styles.more}
              href={detailHref}
              aria-label={`${moreLabel} · ${product.title}`}
            >
              {moreLabel}
            </a>
          ) : null}
        </div>
      </Card>
    </article>
  );
}
