# Roadmap de Zircon Catalog v1

Zircon Catalog será un paquete npm para mostrar productos, abrir su detalle y ofrecer un editor a las aplicaciones que quieran administrar el catálogo. Cada aplicación elige el backend y el almacenamiento de las imágenes.

Cada bloque puede requerir una o varias PRs. Usá el identificador del bloque en el título, por ejemplo `[B01] Define product and image contracts`. Si una PR se cierra o se reemplaza, el trabajo sigue en el mismo bloque. El cierre de un bloque depende de sus criterios de aceptación.

## B00 · Infraestructura

- **Alcance.** React 19, TypeScript, Node.js 24, pnpm, Vite, Vitest, Playwright y CI. Playground de prueba con Zircon Primitives y entorno publicado de Codex Cloud.
- **Aceptación.** Una tarea nueva de Codex Cloud recibe el checkout correcto con sus dependencias. El playground inicial se puede abrir en Vercel.
- **Estado.** Completado.

## B01 · Contratos públicos

- **Alcance.** Definir el producto, el precio en unidades menores con moneda, las imágenes enlazadas y gestionadas, y las interfaces para consultar y administrar productos y subir fotos. El frontend integra estas interfaces mediante adaptadores de la aplicación.
- **Aceptación.** Hay validación y pruebas del modelo, además de ejemplos para usar rutas locales, una base de datos o un hosting de imágenes.
- **Estado.** Completado en la [PR #2](https://github.com/GeorgeValle/zircon-catalog/pull/2). Ver [contratos públicos](contracts.md).

## B02 · Catálogo público

- **Alcance.** Implementar `ProductCard` y `ProductGrid` con variantes `basic`, `standard` y `advanced`, personalizables con props y variables CSS. Con una URL de detalle configurada por la aplicación, la foto y el título abren el producto. El enlace «Ver más» es opcional.
- **Aceptación.** El playground muestra las tres variantes en móvil y escritorio y permite abrir el detalle con toque, clic y teclado. La vista previa de Vercel permite revisar la grilla y una URL directa de detalle.
- **Estado.** Completado en la [PR #3](https://github.com/GeorgeValle/zircon-catalog/pull/3).

## B03 · Editor de catálogo

- **Alcance.** Crear, editar y eliminar productos. El formulario permite pegar una URL o seleccionar un archivo, ver la foto y editar su texto alternativo. El playground público ofrece una demo con datos de ejemplo por sesión.
- **Aceptación.** Funcionan las tres operaciones. Si falla la carga de la foto o el guardado, el editor conserva los datos y permite reintentar. La foto anterior sigue asociada al producto hasta confirmar el reemplazo.
- **Estado.** Completado en la [PR #4](https://github.com/GeorgeValle/zircon-catalog/pull/4).

## B04 · Integración de referencia

- **Alcance.** Conectar el catálogo y el editor a un backend de ejemplo que guarde productos y fotos en disco local. Documentar cómo integrar una base de datos o un hosting de imágenes con los mismos contratos. El ejemplo persistente se ejecuta en local y en CI.
- **Aceptación.** Una prueba E2E crea un producto con foto, lo ve en la grilla, abre su detalle, reemplaza la foto y elimina el producto. La prueba de persistencia confirma que los datos se conservan tras reiniciar el servidor.
- **Estado.** Completado en la [PR #5](https://github.com/GeorgeValle/zircon-catalog/pull/5).

## B05 · Paquete npm y beta

- **Alcance.** Preparar un paquete con entradas públicas para el catálogo y el editor, tipos, estilos e instrucciones de integración. Agregar el enlace al playground publicado en Vercel.
- **Aceptación.** Una app React externa instala el tarball, importa la grilla y el editor, carga los estilos y usa las dos entradas públicas documentadas. La publicación de la beta se realiza después de la aceptación.

## CAT1-A · H1 · Infraestructura y seguridad

- **Base.** B05 integrado en la [PR #6](https://github.com/GeorgeValle/zircon-catalog/pull/6). Se mantienen Catalog 0.1.0-beta.1 y Primitives 0.1.0-beta.4.
- **Alcance.** Homologar el entorno, corregir dependencias y restringir la lectura de imágenes del [ejemplo local](reference-integration.md).
- **Aceptación pendiente.** Instalación congelada, auditorías completas y productivas, pruebas de aplicación y consumidores, revisiones independientes y QA de Dot. Requiere evaluación técnica y aceptación expresa del propietario. CAT1-B queda fuera de este hito.
