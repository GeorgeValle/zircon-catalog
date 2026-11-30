# Zircon Catalog

Infraestructura inicial y playground mínimo de `@zircon-labs/primitives`.

Consultá el [roadmap por bloques](docs/ROADMAP.md) para seguir el desarrollo y los [contratos de productos, precios e imágenes](docs/contracts.md) para integrar un backend propio.

## Desarrollo en WSL

Usar WSL 2 con una distribución Linux actualizada y mantener el repositorio en el sistema de archivos Linux. Instalar Node.js 24.x (por ejemplo, con `nvm install 24 && nvm use 24`) y habilitar Corepack. El repositorio fija pnpm 11.25.0; Corepack lo descargará automáticamente.

```sh
corepack enable
pnpm install --frozen-lockfile
pnpm exec playwright install --with-deps chromium
pnpm check
```

La instalación de dependencias de Chromium puede pedir la contraseña de `sudo`. En WSL se puede abrir el playground desde el navegador de Windows en <http://localhost:5173>:

```sh
pnpm playground:dev
```

Validaciones individuales: `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm test` y `pnpm test:e2e`. `pnpm playground:build` genera el playground en `dist/`. `pnpm check` ejecuta todas las validaciones, incluido el E2E con Chromium; Playwright inicia y detiene el servidor automáticamente.
