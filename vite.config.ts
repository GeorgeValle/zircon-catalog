import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    include: [
      "src/**/*.test.{ts,tsx}",
      "packages/catalog/src/**/*.test.{ts,tsx}",
      "examples/**/*.test.ts",
    ],
    setupFiles: ["./src/test-setup.ts"],
  },
});
