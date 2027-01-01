# Zircon Catalog

Infraestructura inicial y playground mínimo de `@zircon-labs/primitives`.

Consultá el [roadmap por bloques](docs/ROADMAP.md) para seguir el desarrollo y los [contratos de productos, precios e imágenes](docs/contracts.md) para integrar un backend propio.

## Desarrollo en WSL

Usar WSL 2 con una distribución Linux actualizada y mantener el repositorio en el sistema de archivos Linux. Desde la raíz del checkout verificado, instalar Node.js 24.24.0 con nvm. Usar Corepack 0.37.0 y pnpm 11.29.1.

```sh
nvm install
nvm use
npm install --global --ignore-scripts --strict-peer-deps corepack@0.37.0
corepack enable
pnpm install --frozen-lockfile
pnpm exec playwright install --with-deps chromium
pnpm check
pnpm catalog:build
pnpm audit
pnpm audit --prod
```

La instalación de dependencias de Chromium puede pedir la contraseña de `sudo`. En WSL se puede abrir el playground desde el navegador de Windows en <http://localhost:5173>:

```sh
pnpm playground:dev
```

Validaciones individuales: `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm test` y `pnpm test:e2e`. `pnpm playground:build` genera el playground en `dist/`. `pnpm check` ejecuta todas las validaciones, incluido el E2E con Chromium; Playwright inicia y detiene el servidor automáticamente.

## Catálogo público

El playground muestra las variantes `basic`, `standard` y `advanced`.
El detalle también se puede abrir directamente en `/productos/mochila-senda`.

`ProductCard` y `ProductGrid` se importan desde `packages/catalog/src/catalog.ts` y reciben
productos que la aplicación puede obtener mediante `CatalogReader`. Cargá
`@zircon-labs/primitives/styles.css` en la entrada de la aplicación.

```tsx
<ProductGrid
  products={products}
  variant="standard"
  locale="es-AR"
  getDetailHref={(product) => `/productos/${encodeURIComponent(product.id)}`}
  showMoreLink
/>
```

En una tarjeta individual, pasá `detailHref`. El título y la foto enlazan a esa
URL. `showMoreLink` agrega «Ver más» y `moreLabel` permite cambiar su texto.
`headingLevel` adapta la jerarquía del título y `formatPrice` permite usar un
formateador de la aplicación. La grilla admite un `emptyMessage`.

Usá `className` o `style` en la tarjeta o en la grilla. Las variables CSS
`--catalog-grid-gap`, `--catalog-column-min`, `--catalog-image-ratio`,
`--catalog-card-padding`, `--catalog-title-size` y `--catalog-price-color`
permiten ajustar la composición y se pueden heredar desde un contenedor.

## Editor de catálogo

Abrí **Administrar catálogo** en el playground. La demo comparte los productos
confirmados con la grilla y el detalle durante la navegación en la misma página.
Una recarga restaura los datos de ejemplo. En **Simular demoras y errores** se
pueden reproducir fallas de subida, guardado, alta sin confirmación y conflicto.

Usá `CatalogEditor` desde `packages/catalog/src/editor.ts` con un `CatalogRepository`,
`currencyOptions`, `defaultCurrency` y, para seleccionar archivos, un
`CatalogImageUploader`. `onChange` informa altas, ediciones y borrados
confirmados. `onListRefresh` entrega la lista recuperada al revisar un alta
incierta. `resolveImageSrc` permite resolver la referencia para mostrarla sin
alterar el valor guardado.

Un alta que devuelve `UNAVAILABLE` o pierde la respuesta se trata como
incierta. El editor solicita revisar una lista actualizada y exige una decisión
explícita antes de volver a crear. Si el backend confirma que rechazó el alta,
debe devolver el código de rechazo correspondiente de B01. En caso de conflicto
de edición, el editor conserva el borrador, consulta la versión actual y exige
una acción explícita para volver a intentar la escritura. El repositorio sigue
siendo responsable de detectar conflictos.

## Integración de referencia

Con Node 24 y las dependencias instaladas con `pnpm install --frozen-lockfile`,
ejecutá `pnpm playground:dev:reference`. Abrí la URL que imprime Vite y
desplegá **Administrar catálogo**. Los productos y sus fotos se conservan al
reiniciar. El catálogo arranca vacío y usa `.catalog-data/` por defecto. Para
elegir otro directorio, definí `CATALOG_DATA_DIR` al iniciar.

`pnpm reference:serve` inicia solo la API. `CATALOG_PORT` cambia su puerto
(predeterminado `4181`). El playground habitual y Vercel usan la demo en
memoria.

Para revisar qué fotos están listas para limpiar, detené el servidor y ejecutá
`pnpm reference:cleanup` con el mismo directorio de datos. Solo
`pnpm reference:cleanup --apply` ejecuta el borrado.

[Protocolo HTTP, persistencia y adaptadores](docs/reference-integration.md).

## Paquete npm

Los imports públicos, los estilos y los ejemplos de integración están en el
[README del paquete](packages/catalog/README.md). El
[playground público](https://zircon-catalog.vercel.app/) corre la demo en memoria.

```sh
pnpm catalog:build
mkdir -p /tmp/zircon-catalog-package
pnpm --dir packages/catalog pack --pack-destination /tmp/zircon-catalog-package
pnpm catalog:verify-tarball /tmp/zircon-catalog-package/zircon-labs-catalog-0.1.0-beta.1.tgz
```

La verificación instala el mismo tarball en dos apps React y un consumidor
NodeNext. Escribe el inventario, el SHA-256 y los resultados junto al archivo.
