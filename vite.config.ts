import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import manifest from "./package.json" with { type: "json" };

export default defineConfig({
  root: fileURLToPath(new URL("./examples/playground", import.meta.url)),
  base: "./",
  define: {
    __KEYVIZ_IS_PRIVATE__: JSON.stringify(manifest.private === true),
  },
  build: {
    target: "es2022",
  },
});
