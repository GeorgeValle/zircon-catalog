import type { CatalogProduct } from "../packages/catalog/src/index";

export const products: readonly CatalogProduct[] = [
  {
    id: "mochila-senda",
    title: "Mochila Senda",
    description:
      "Lona resistente, correas regulables y espacio para llevar lo esencial.",
    price: { amountMinor: 6890000, currency: "ARS" },
    image: {
      kind: "linked",
      src: "/catalog/backpack.webp",
      alt: "Mochila de lona caqui con correas marrones",
    },
  },
  {
    id: "auriculares-niebla",
    title: "Auriculares Niebla",
    description:
      "Auriculares inalámbricos con almohadillas acolchadas y vincha ajustable.",
    price: { amountMinor: 12490000, currency: "ARS" },
    image: {
      kind: "linked",
      src: "/catalog/headphones.webp",
      alt: "Auriculares de vincha color marfil",
    },
  },
  {
    id: "camara-lumen",
    title: "Cámara Lumen",
    description:
      "Cámara compacta con controles manuales para fotografía cotidiana.",
    price: { amountMinor: 38990000, currency: "ARS" },
    image: {
      kind: "linked",
      src: "/catalog/camera.webp",
      alt: "Cámara negra con lente frontal",
    },
  },
];

export function getProductHref(product: CatalogProduct): string {
  return `/productos/${product.id}`;
}
