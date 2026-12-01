import type {
  CatalogImage,
  CatalogImageUploader,
  CatalogProduct,
  CatalogRepository,
  CatalogResult,
  ProductDraft,
} from "../contracts.js";

export type CatalogChange =
  | { type: "created" | "updated"; product: CatalogProduct }
  | { type: "deleted"; id: string };

export interface PreparedProduct {
  product: CatalogProduct;
  update: (draft: ProductDraft) => Promise<CatalogResult<CatalogProduct>>;
  remove: () => Promise<CatalogResult<void>>;
}

export interface CatalogEditorProps {
  repository: CatalogRepository;
  prepareProduct?: (id: string) => Promise<CatalogResult<PreparedProduct>>;
  imageUploader?: CatalogImageUploader;
  currencyOptions: readonly string[];
  defaultCurrency: string;
  locale?: string;
  onChange?: (change: CatalogChange) => void;
  onListRefresh?: (products: readonly CatalogProduct[]) => void;
  resolveImageSrc?: (image: CatalogImage) => string;
}
