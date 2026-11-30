import type {
  CatalogImage,
  CatalogImageUploader,
  CatalogProduct,
  CatalogRepository,
} from "../contracts";

export type CatalogChange =
  | { type: "created" | "updated"; product: CatalogProduct }
  | { type: "deleted"; id: string };

export interface CatalogEditorProps {
  repository: CatalogRepository;
  imageUploader?: CatalogImageUploader;
  currencyOptions: readonly string[];
  defaultCurrency: string;
  locale?: string;
  onChange?: (change: CatalogChange) => void;
  onListRefresh?: (products: readonly CatalogProduct[]) => void;
  resolveImageSrc?: (image: CatalogImage) => string;
}
