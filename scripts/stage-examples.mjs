import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { build } from "vite";

// Bundle only public package entries. Resolve through exports just like a
// consumer, so a private module can't accidentally become a working demo.
export async function stageExamples(files, pages, read) {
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
  };
  const entry = Object.fromEntries(
    Object.entries(entries).map(([name, specifier]) => [
      name,
      fileURLToPath(import.meta.resolve(specifier)),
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
        throw new Error("Unexpected Expo asset " + chunk.fileName);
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
  files.set("example.css", read("example.css"));
  files.set("source.js", read("source.js"));
  const shell = read("shell.html").toString();
  for (const { route, sources } of pages) {
    if (!sources.includes("example.js"))
      throw new Error("Missing example.js in " + route);
    const original = files.get(route + "index.html").toString();
    if (!original.includes("<body>") || !original.includes("</body>"))
      throw new Error("Missing example body in " + route);
    files.set(route + "example.html", original);
    const withShellStyle = original.includes('href="../../example.css"')
      ? original
      : original.replace(
          "</head>",
          '<link rel="stylesheet" href="../../example.css" data-expo-shell>\n</head>',
        );
    files.set(
      route + "index.html",
      withShellStyle
        .replace(
          "<body>",
          '<body><header><a href="../../">← Keyviz Expo</a><a href="#source">View source ↓</a></header>',
        )
        .replace("</body>", () => shell + "\n</body>"),
    );
  }
}
