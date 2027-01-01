import { stageBrowserPackage } from "./stage-browser-package.mjs";

export async function stageExamples(files, pages, read) {
  await stageBrowserPackage(files);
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
