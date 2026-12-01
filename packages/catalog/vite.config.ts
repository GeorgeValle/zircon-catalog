import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  build: {
    target: "es2022",
    sourcemap: false,
    cssCodeSplit: false,
    lib: {
      entry: {
        index: fileURLToPath(new URL("./src/index.ts", import.meta.url)),
        catalog: fileURLToPath(new URL("./src/catalog.ts", import.meta.url)),
        editor: fileURLToPath(new URL("./src/editor.ts", import.meta.url)),
      },
      formats: ["es"],
      fileName: (_format, entry) => `${entry}.js`,
      cssFileName: "styles",
    },
    rollupOptions: {
      external: /^(?:react|react-dom|@zircon-labs\/primitives)(?:\/|$)/,
    },
  },
});
