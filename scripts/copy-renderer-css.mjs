import { copyFileSync } from "node:fs";

copyFileSync(
  new URL("../src/renderers/html.css", import.meta.url),
  new URL(import.meta.resolve("keyviz/renderers/html.css")),
);
