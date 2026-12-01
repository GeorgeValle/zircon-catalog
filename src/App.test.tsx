import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { App } from "./App";
import { ProductCard, ProductGrid } from "../packages/catalog/src/catalog";
import { products } from "./playground-products";
afterEach(cleanup);

test("shows all variants and reserves the extra link for advanced", () => {
  render(<App pathname="/" />);
  for (const variant of ["basic", "standard", "advanced"]) {
    const section = within(screen.getByRole("region", { name: variant }));
    expect(section.getAllByRole("article")).toHaveLength(products.length);
    expect(section.getAllByRole("article")[0]).toHaveAttribute(
      "data-variant",
      variant,
    );
    const firstCard = within(section.getAllByRole("article")[0]);
    expect(
      firstCard.getByRole("heading", { name: products[0].title }),
    ).toBeVisible();
    expect(firstCard.getByText(products[0].description)).toBeVisible();
    expect(firstCard.getByRole("img")).toHaveAttribute(
      "alt",
      products[0].image?.alt,
    );
    const moreLink = firstCard.queryByRole("link", { name: /Ver más/ });
    if (variant === "advanced") {
      expect(moreLink).toHaveAttribute("href", "/productos/mochila-senda");
    } else {
      expect(moreLink).not.toBeInTheDocument();
    }
  }
});

test("keeps the card static without a URL and recovers when a failed image source changes", () => {
  const product = products[0];
  const { rerender } = render(<ProductCard product={product} showMoreLink />);
  expect(screen.queryByRole("link")).not.toBeInTheDocument();
  fireEvent.error(screen.getByRole("img"));
  expect(screen.getByText("Sin foto")).toBeVisible();

  rerender(<ProductCard product={products[1]} />);
  expect(screen.getByRole("img")).toHaveAttribute(
    "src",
    products[1].image?.src,
  );
  expect(screen.queryByText("Sin foto")).not.toBeInTheDocument();
});

test("allows applications to customize price text and the grid empty state", () => {
  const { rerender } = render(
    <ProductGrid
      products={products.slice(0, 1)}
      formatPrice={({ amountMinor }) => `${amountMinor} puntos`}
    />,
  );
  expect(screen.getByText("6890000 puntos")).toBeVisible();
  rerender(<ProductGrid products={[]} emptyMessage="Catálogo vacío" />);
  expect(screen.getByText("Catálogo vacío")).toBeVisible();
});

test("formats prices without losing minor units at the safe integer boundary", () => {
  render(
    <ProductCard
      product={{
        ...products[0],
        price: { amountMinor: Number.MAX_SAFE_INTEGER, currency: "KWD" },
      }}
      locale="en-US"
    />,
  );
  expect(screen.getByText(/KWD\s+9,007,199,254,740\.991/)).toBeVisible();
});

test("handles unknown product URLs", () => {
  render(<App pathname="/productos/desconocido" />);
  expect(
    screen.getByRole("heading", { name: "Producto no encontrado" }),
  ).toBeVisible();
  expect(
    screen.getByRole("link", { name: "Volver al catálogo" }),
  ).toHaveAttribute("href", "/");
});
