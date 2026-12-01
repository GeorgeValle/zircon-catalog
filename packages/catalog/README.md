# Zircon Catalog

Componentes React para mostrar productos y administrarlos con el backend que
elija tu aplicación.

## Instalación

```sh
npm install @zircon-labs/catalog@beta @zircon-labs/primitives@0.1.0-beta.4
```

La app debe usar React 19 y la versión correspondiente de React DOM. Cargá los
estilos una vez en su entrada principal, en este orden.

```tsx
import "@zircon-labs/primitives/styles.css";
import "@zircon-labs/catalog/styles.css";
```

## Catálogo

```tsx
import { ProductCard, ProductGrid } from "@zircon-labs/catalog/catalog";
import type { CatalogProduct } from "@zircon-labs/catalog";

export function Gallery({ products }: { products: readonly CatalogProduct[] }) {
  return (
    <>
      {products[0] && <ProductCard product={products[0]} locale="es-AR" />}
      <ProductGrid
        products={products}
        variant="standard"
        locale="es-AR"
        getDetailHref={(product) =>
          `/productos/${encodeURIComponent(product.id)}`
        }
        showMoreLink
      />
    </>
  );
}
```

Las variantes son `basic`, `standard` y `advanced`. Podés personalizar la grilla
con `className`, `style` y variables CSS como `--catalog-grid-gap`,
`--catalog-column-min` y `--catalog-image-ratio`.

## Editor con tu backend

```tsx
import { CatalogEditor, type CatalogChange } from "@zircon-labs/catalog/editor";
import type {
  CatalogImageUploader,
  CatalogRepository,
} from "@zircon-labs/catalog";

export function AdminCatalog({
  repository,
  imageUploader,
  onChange,
}: {
  repository: CatalogRepository;
  imageUploader: CatalogImageUploader;
  onChange: (change: CatalogChange) => void;
}) {
  return (
    <CatalogEditor
      repository={repository}
      imageUploader={imageUploader}
      currencyOptions={["ARS"]}
      defaultCurrency="ARS"
      locale="es-AR"
      onChange={onChange}
    />
  );
}
```

Implementá `CatalogRepository` para consultar y persistir productos. Si ofrecés
carga de archivos, implementá `CatalogImageUploader` para devolver una referencia
`stored`. La aplicación puede aplicar a su grilla los cambios confirmados que
recibe en `onChange`. Los adaptadores con control de concurrencia pueden pasar
`prepareProduct` para fijar la versión de edición o borrado. Devolvé
`CONFLICT` cuando esa versión ya no esté vigente. Si el resultado del alta es
incierto, devolvé `UNAVAILABLE` para que el editor consulte la lista antes de
ofrecer otro intento.

Importá `parseProductDraft` y los tipos de B01 desde `@zircon-labs/catalog` para
validar los datos en Node ESM. La raíz no requiere cargar React ni CSS. Guardá
los precios como enteros en unidades menores con su moneda. Para fotos
gestionadas, conservá el ID opaco y resolvé la URL de entrega al leer el producto.

- [Playground público](https://zircon-catalog.vercel.app/)
- [Contratos B01](https://github.com/GeorgeValle/zircon-catalog/blob/main/docs/contracts.md)
- [Integración de referencia](https://github.com/GeorgeValle/zircon-catalog/blob/main/docs/reference-integration.md)
