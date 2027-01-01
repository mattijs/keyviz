import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { build } from "vite";

const entries = {
  core: "keyviz/core",
  geometry: "keyviz/geometry",
  controller: "keyviz/controller",
  controls: "keyviz/controls",
  viewer: "keyviz/viewer",
  svg: "keyviz/renderers/svg",
  html: "keyviz/renderers/html",
  adapters: "keyviz/adapters",
  compact: "keyviz/adapters/compact",
  qmk: "keyviz/adapters/qmk",
};

// Resolve through public exports just as a browser consumer would.
export async function stageBrowserPackage(files, names = Object.keys(entries)) {
  const entry = Object.fromEntries(
    names.map((name) => [
      name,
      fileURLToPath(import.meta.resolve(entries[name])),
    ]),
  );
  const output = await build({
    configFile: false,
    publicDir: false,
    logLevel: "error",
    build: {
      lib: {
        entry,
        formats: ["es"],
        fileName: (_format, name) => name + ".js",
      },
      write: false,
      target: "es2022",
      minify: false,
    },
  });
  for (const result of [output].flat()) {
    for (const chunk of result.output) {
      if (chunk.type !== "chunk")
        throw new Error("Unexpected browser package asset " + chunk.fileName);
      files.set("lib/" + chunk.fileName, chunk.code);
    }
  }
  files.set(
    "lib/LICENSE",
    readFileSync(new URL("../LICENSE", import.meta.url)),
  );
  files.set(
    "lib/AJV-LICENSE",
    readFileSync(new URL("../node_modules/ajv/LICENSE", import.meta.url)),
  );
  files.set(
    "lib/html.css",
    readFileSync(new URL(import.meta.resolve("keyviz/renderers/html.css"))),
  );
  files.set(
    "lib/controls.css",
    readFileSync(new URL(import.meta.resolve("keyviz/controls.css"))),
  );
}
