import { copyFileSync } from "node:fs";

for (const [source, entry] of [
  ["renderers/html.css", "keyviz/renderers/html.css"],
  ["controls/controls.css", "keyviz/controls.css"],
]) {
  copyFileSync(
    new URL("../src/" + source, import.meta.url),
    new URL(import.meta.resolve(entry)),
  );
}
