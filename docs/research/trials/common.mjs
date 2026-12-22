import { build } from "esbuild";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

export const work = fileURLToPath(new URL(".", import.meta.url));
export const repo = process.cwd();
export const requireRoot = createRequire(resolve(repo, "package.json"));
export const fork = "./kle-serial2-e70fbaa1c633a7091d41269396db189daef38bd3/dist/index.js";
export const kleNg = "./kle-ng-019d17fe5029018d9835197900b9ac2c6bfd651a/src/utils";
export const tools = "./keymap-layout-tools-16182b20803893736ce9c5b856b9762cbc016435/keymap-layout-tools/lib";

// Standalone, minified browser entry. Compare like-for-like, no source maps.
export async function bundle(contents) {
  const result = await build({
    stdin: { contents, resolveDir: work, loader: "ts" },
    write: false, bundle: true, minify: true, target: "es2022",
    format: "esm", platform: "browser", metafile: true, logLevel: "silent",
  });
  const file = result.outputFiles[0];
  return { code: file.text, bytes: file.contents.length,
    gzip: gzipSync(file.contents, { level: 9 }).length,
    inputs: Object.keys(result.metafile.inputs) };
}

export async function withBrowser(run) {
  const { chromium } = requireRoot("@playwright/test");
  const browser = await chromium.launch({ executablePath: process.env.KEYVIZ_CHROMIUM_PATH });
  try {
    const page = await browser.newPage();
    await page.route("**/*", route => route.abort());
    return await run(page);
  } finally {
    await browser.close();
  }
}
