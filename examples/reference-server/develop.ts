import { createServer } from "vite";
import { createCatalogServer } from "./http.ts";

const api = createCatalogServer(
  process.env.CATALOG_DATA_DIR ?? ".catalog-data",
);
try {
  const port = Number(process.env.CATALOG_PORT ?? 4181);
  await new Promise<void>((resolve, reject) => {
    api.once("error", reject);
    api.listen(port, "127.0.0.1", resolve);
  });
  const address = api.address();
  if (!address || typeof address === "string")
    throw new Error("No se pudo iniciar la API");
  const target = `http://127.0.0.1:${address.port}`;
  const vite = await createServer({
    mode: "reference",
    server: {
      host: "127.0.0.1",
      proxy: {
        "/api/catalog": { target, changeOrigin: false },
        "/media/catalog": { target, changeOrigin: false },
      },
    },
  });
  await vite.listen();
  vite.printUrls();
  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.once(signal, () => {
      void vite.close().finally(() => api.close());
    });
  }
} catch (error) {
  api.close();
  throw error;
}
