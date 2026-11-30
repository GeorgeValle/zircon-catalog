# Integración de referencia

El servidor vive en `examples/reference-server/` y escucha en loopback. En
`pnpm playground:dev:reference` Vite conecta los prefijos `/api/catalog` y
`/media/catalog` por el mismo origen. El servidor comprueba el host y el origen
de las mutaciones. La aplicación integradora debe implementar su propia
autorización. El build público usa los datos en memoria.

## API y precondiciones

| Método y ruta                      | Resultado                                |
| ---------------------------------- | ---------------------------------------- |
| `GET /api/catalog/products`        | `200` y colección                        |
| `GET /api/catalog/products/:id`    | `200`, producto y `ETag`                 |
| `POST /api/catalog/products`       | `201`, producto, `ETag` y `Location`     |
| `PUT /api/catalog/products/:id`    | `200`, reemplazo completo y nuevo `ETag` |
| `DELETE /api/catalog/products/:id` | `204`                                    |
| `POST /api/catalog/images`         | `201` y referencia `stored`              |
| `GET /media/catalog/:assetId.webp` | `200` y bytes WebP                       |

`PUT` y `DELETE` requieren `If-Match`. Un token ausente da `428`, una
revisión obsoleta da `412` y un producto ausente da `404`. El editor de
referencia fija el producto y el token de un solo GET al preparar cada
operación. Las lecturas de catálogo no sustituyen el token de un formulario
abierto. Para reintentar después de un conflicto, el usuario consulta la
versión vigente y confirma expresamente. El servidor vuelve a comprobar el
token en la transacción.

El cliente de `src/playground-http.ts` devuelve `CatalogResult`. Traduce un
rechazo de validación del servidor a `INVALID_INPUT`, un recurso inexistente a
`NOT_FOUND`, una denegación a `FORBIDDEN` y una precondición fallida a
`CONFLICT`. Una respuesta perdida, inválida o de infraestructura se trata como
`UNAVAILABLE`. Ante un alta incierta se consulta la lista antes de volver a
crear. Ante un borrado incierto se consulta el ID y, si todavía existe, se pide
nueva confirmación. B01 no aporta una clave de idempotencia para altas.

## Carga, almacenamiento y limpieza

El cliente envía un `FormData` con un campo `file` y un campo de texto `alt`.
El servidor lee el stream de `node:http` y corta en **5 MiB + 64 KiB**,
reservando los 64 KiB para delimitadores, encabezados y campos multipart.
Luego parsea el cuerpo acotado con `Response.formData()` de Node 24 y aplica
el límite independiente de **5 MiB** al archivo. `sharp` decodifica JPEG, PNG
y WebP estáticos de hasta **25 megapíxeles** y reexporta WebP sin metadatos.
La dependencia vive en el workspace del servidor. pnpm usa sus binarios
precompilados para la plataforma.

`CATALOG_DATA_DIR` contiene SQLite y `media/`. SQLite conserva la referencia
por `assetId`, el texto alternativo y la revisión del producto. El archivo
se sincroniza y renombra antes de publicar su fila de metadatos. La URL se
deriva del ID. Los productos, sus referencias y la marca del último
desvínculo cambian en una sola transacción. Las fotos enlazadas se guardan tal
como llegan y el servidor no las descarga.

Un bloqueo SQLite del directorio impide correr el servidor y la limpieza a la
vez y se libera al terminar el proceso. La limpieza simula por defecto. Para
aplicarla, usá `--apply` con el servidor detenido. Los archivos sin referencias
tienen 24 horas de gracia desde que quedaron desvinculados, o desde que se
subieron si nunca se asociaron. Los archivos gestionados por varios productos
se conservan mientras alguno los referencie. Los temporales y archivos sin
metadatos se consideran por su fecha de modificación.

## Otros adaptadores

Con una base de datos, implementá `CatalogRepository` traduciendo las lecturas
a consultas y las mutaciones a transacciones. Una revisión de fila y una
actualización condicional permiten devolver `CONFLICT` para una escritura
obsoleta. Con un servicio de imágenes, implementá `CatalogImageUploader`
devolviendo el identificador opaco del proveedor y una URL de entrega. Guardá
el identificador y el texto alternativo. Si el proveedor usa URLs firmadas,
resolvé una URL nueva al leer. Desvinculá la imagen anterior solo después de
confirmar el producto y limpiá los archivos sin referencias según tu política.
