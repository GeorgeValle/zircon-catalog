# Contratos de Zircon Catalog

El punto de entrada de los contratos en el repositorio es `packages/catalog/src/index.ts`. El paquete los exporta desde `@zircon-labs/catalog`. El catálogo público usa `CatalogReader`. El editor usa `CatalogRepository` y, para la carga de archivos, `CatalogImageUploader`. La aplicación implementa esas interfaces con su propio backend.

## Producto y precio

- `ProductDraft` contiene `title`, `description`, `price` y la imagen principal opcional. `CatalogProduct` agrega el `id` que asigna el backend. Una actualización reemplaza los campos editables. Omitir `image` en esa actualización quita la foto del producto.
- `price.amountMinor` expresa un importe como entero seguro y no negativo. Por ejemplo, `$ 18.500,00` en pesos argentinos se representa como `{ amountMinor: 1850000, currency: "ARS" }`. La escala depende de la moneda. Los textos del formulario y de la grilla se formatean en la interfaz.
- `parseProductDraft` acepta datos de entrada desconocidos, comprueba la forma del borrador e informa el primer campo inválido. Quita los espacios exteriores del título y comprueba que el código de moneda tenga tres letras ASCII mayúsculas. La aplicación puede aplicar reglas adicionales, como limitar las monedas admitidas por el comercio.

## Imágenes

Ambas variantes llevan `src` y `alt`. `src` admite una URL HTTP(S) o una ruta del mismo sitio que empiece con `/`. Usá `alt: ""` para una imagen decorativa.

| Tipo     | Uso                                                      | Qué persiste la aplicación                                                                                           |
| -------- | -------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `linked` | Foto estática del sitio o URL publicada por otra fuente. | La ruta o URL y el texto alternativo.                                                                                |
| `stored` | Foto que la aplicación subió mediante su propio backend. | El identificador `assetId` y el texto alternativo. El backend puede resolver `src` cada vez que entrega el producto. |

Por ejemplo, para enlazar un archivo estático se envía este borrador al repositorio:

```ts
await repository.createProduct({
  title: "Taza Nube",
  description: "Cerámica esmaltada.",
  price: { amountMinor: 1850000, currency: "ARS" },
  image: {
    kind: "linked",
    src: "/productos/taza-nube.webp",
    alt: "Taza de cerámica blanca",
  },
});
```

Para subir el archivo que eligió el administrador, el editor puede usar este flujo:

```ts
const uploaded = await uploader.uploadImage({
  file: selectedFile,
  fileName: selectedFile.name,
  alt: "Taza de cerámica blanca",
});

if (uploaded.ok) {
  await repository.updateProduct(productId, {
    ...draft,
    image: uploaded.value,
  });
}
```

El backend de la aplicación puede resolver la referencia de distintas maneras:

| Destino             | `assetId`                                            | `src`                                                                            |
| ------------------- | ---------------------------------------------------- | -------------------------------------------------------------------------------- |
| Disco del servidor  | Nombre de archivo interno asignado por el backend.   | Ruta HTTP como `/media/taza-nube.webp`.                                          |
| Base de datos       | Identificador de la fila que contiene la imagen.     | Ruta de la aplicación que entrega el archivo.                                    |
| Hosting de imágenes | Identificador del archivo asignado por el proveedor. | URL de entrega del proveedor, renovada al leer el producto si tiene vencimiento. |

Una vista previa temporal del navegador se usa durante la edición.

La imagen anterior sigue asociada al producto hasta que el guardado con la nueva se confirma. El backend decide cómo limpiar archivos que quedaron sin asociar o que ya no usa ningún producto.

## Respuestas del backend

Las operaciones devuelven `CatalogResult<T>`. En caso de éxito, `createProduct` devuelve el producto con el ID asignado y `updateProduct` devuelve el producto actualizado con el mismo ID. `deleteProduct` confirma el borrado con `{ ok: true, value: undefined }`. Cuando el ID no existe, `getProduct`, `updateProduct` y `deleteProduct` devuelven `NOT_FOUND`.

Las fallas esperadas se representan con `INVALID_INPUT`, `NOT_FOUND`, `FORBIDDEN`, `CONFLICT` o `UNAVAILABLE`. El adaptador traduce a estos códigos los errores de su backend o proveedor. La aplicación define cómo autoriza las operaciones del editor y valida los archivos que recibe.
