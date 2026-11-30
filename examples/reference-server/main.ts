import { createCatalogServer } from "./http.ts";
import { openCatalog } from "./store.ts";

const directory = process.env.CATALOG_DATA_DIR ?? ".catalog-data";
const args = process.argv.slice(2);
if (args[0] === "cleanup") {
  if (args.length > 2 || (args[1] && args[1] !== "--apply"))
    throw new Error("Uso: cleanup [--apply]");
  const store = openCatalog(directory);
  try {
    const apply = args[1] === "--apply";
    const files = store.cleanup(apply);
    console.log(apply ? "Archivos eliminados:" : "Simulación; se eliminarían:");
    console.log(files.length ? files.join("\n") : "(ninguno)");
  } finally {
    store.close();
  }
} else {
  const server = createCatalogServer(directory);
  server.listen(Number(process.env.CATALOG_PORT ?? 4181), "127.0.0.1", () => {
    const address = server.address();
    if (address && typeof address !== "string")
      console.log(`Catalog API listening on ${address.port}`);
  });
  process.on("SIGINT", () => server.close());
  process.on("SIGTERM", () => server.close());
}
