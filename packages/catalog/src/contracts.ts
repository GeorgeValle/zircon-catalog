export interface CatalogPrice {
  amountMinor: number;
  currency: string;
}

export interface LinkedCatalogImage {
  kind: "linked";
  src: string;
  alt: string;
}

export interface StoredCatalogImage {
  kind: "stored";
  assetId: string;
  src: string;
  alt: string;
}

export type CatalogImage = LinkedCatalogImage | StoredCatalogImage;

export interface ProductDraft {
  title: string;
  description: string;
  price: CatalogPrice;
  image?: CatalogImage;
}

export interface CatalogProduct extends ProductDraft {
  id: string;
}

export interface CatalogError {
  code:
    "INVALID_INPUT" | "NOT_FOUND" | "FORBIDDEN" | "CONFLICT" | "UNAVAILABLE";
  message?: string;
  field?: keyof ProductDraft;
}

export type CatalogResult<T> =
  { ok: true; value: T } | { ok: false; error: CatalogError };

export interface CatalogReader {
  listProducts(): Promise<CatalogResult<readonly CatalogProduct[]>>;
  getProduct(id: string): Promise<CatalogResult<CatalogProduct>>;
}

export interface CatalogRepository extends CatalogReader {
  createProduct(input: ProductDraft): Promise<CatalogResult<CatalogProduct>>;
  updateProduct(
    id: string,
    input: ProductDraft,
  ): Promise<CatalogResult<CatalogProduct>>;
  deleteProduct(id: string): Promise<CatalogResult<void>>;
}

export interface CatalogImageUpload {
  file: Blob;
  fileName: string;
  alt: string;
}

export interface CatalogImageUploader {
  uploadImage(
    input: CatalogImageUpload,
  ): Promise<CatalogResult<StoredCatalogImage>>;
}
