import { execFileSync } from "node:child_process";
import {
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve, sep } from "node:path";
import process from "node:process";
import { expect, test } from "@playwright/test";

const entries = [
  "keyviz/adapters",
  "keyviz/core",
  "keyviz/controller",
  "keyviz/viewer",
  "keyviz/renderers/html",
  "keyviz/renderers/html.css",
];
const npmPath = process.env.npm_execpath;
const npm = (...args: string[]) =>
  execFileSync(
    npmPath ? process.execPath : "npm",
    [...(npmPath ? [npmPath] : []), ...args],
    { encoding: "utf8" },
  );

test("the packed controller and attached HtmlRenderer work as unbundled browser ESM and CSS over HTTP", async ({
  page,
}) => {
  const temporary = realpathSync(
    mkdtempSync(join(tmpdir(), "keyviz-renderer-consumer-")),
  );
  const packageDir = join(temporary, "node_modules", "keyviz");
  const dist = join(packageDir, "dist");
  const server = createServer();
  try {
    // Actual local tarball install, not a path into the repository or a package self-reference.
    const [pack] = JSON.parse(
      npm(
        "pack",
        "--json",
        "--ignore-scripts",
        "--pack-destination",
        temporary,
      ),
    ) as {
      filename: string;
      files: { path: string }[];
    }[];
    expect(
      pack!.files.every(({ path }) =>
        /^(dist\/|src\/model\/schemas\/|README\.md$|LICENSE$|package\.json$)/.test(
          path,
        ),
      ),
    ).toBe(true);
    writeFileSync(
      join(temporary, "package.json"),
      '{"private":true,"type":"module"}',
    );
    npm(
      "install",
      "--offline",
      "--ignore-scripts",
      "--no-audit",
      "--no-fund",
      "--prefix",
      temporary,
      join(temporary, pack!.filename),
    );
    const manifest = JSON.parse(
      readFileSync(join(packageDir, "package.json"), "utf8"),
    );
    expect(manifest.private).toBe(true);
    expect(manifest.dependencies ?? {}).toEqual({});
    expect(manifest.sideEffects).toContain("./dist/renderers/html.css");

    const runNode = (source: string) =>
      execFileSync(process.execPath, ["--input-type=module", "-e", source], {
        cwd: temporary,
        encoding: "utf8",
      });
    const imports: Record<string, string> = JSON.parse(
      runNode(`
      import assert from "node:assert/strict";
      import { registerHooks } from "node:module";
      import { fileURLToPath } from "node:url";
      import { relative } from "node:path";
      const files = [];
      registerHooks({ load(url, context, next) {
        files.push(url);
        return next(url, context);
      } });
      assert.equal(typeof document, "undefined");
      const { KeyvizError } = await import("keyviz/core");
      assert(files.some(url => url.endsWith("/core/index.js")));
      assert(!files.some(url => /\\/(renderers|adapters|controller|controls|viewer)\\//.test(url)), files.join("\\n"));
      files.length = 0;
      files.length = 0;
      const { createKeyboard } = await import("keyviz/controller");
      assert(files.some(url => url.endsWith("/controller/index.js")));
      assert(!files.some(url => /\\/(renderers|adapters|controls|viewer)\\//.test(url) || url.endsWith(".css")), files.join("\\n"));
      const keyboard = createKeyboard({ layout: {
        schemaVersion: 1, units: "u", id: "test", name: "Test", defaultLayout: "main",
        layouts: [{ id: "main", elements: [
          { id: "key", kind: "key", pose: { x: 0, y: 0 }, shape: { type: "rect", w: 1, h: 1 } }
        ] }]
      } });
      assert.equal(keyboard.getSnapshot().revision, 0);
      keyboard.select(["key"]);
      assert.equal(keyboard.exportScene().elements[0].selected, false);
      await assert.rejects(import("keyviz/controller/view-interaction"), { code: "ERR_PACKAGE_PATH_NOT_EXPORTED" });
      files.length = 0;
      const { attach } = await import("keyviz/viewer");
      assert.equal(typeof attach, "function");
      assert(!files.some(url => /\\/(renderers|adapters|controls)\\//.test(url) || url.endsWith(".css")), files.join("\\n"));
      keyboard.dispose();
      files.length = 0;
      const { HtmlRenderer } = await import("keyviz/renderers/html");
      assert(files.some(url => url.endsWith("/renderers/html.js")));
      assert(!files.some(url => /\\/(svg[^/]*\\.js|adapters\\/|controller\\/|controls\\/|viewer\\/)/.test(url)), files.join("\\n"));
      assert(!files.some(url => url.endsWith(".css")), files.join("\\n"));
      const html = new HtmlRenderer();
      assert.equal(html.capabilities.interactive, true);
      assert.throws(() => html.update({}), { name: KeyvizError.name, code: "INVALID_LIFECYCLE" });
      assert.throws(() => html.mount(null, {}), { name: KeyvizError.name, code: "INVALID_LIFECYCLE" });
      html.dispose();
      const { SvgRenderer } = await import("keyviz/renderers/svg");
      assert.equal(new SvgRenderer().capabilities.interactive, true);
      const root = ${JSON.stringify(packageDir)};
      console.log(JSON.stringify(Object.fromEntries(${JSON.stringify(entries)}.map(specifier => [
        specifier, "/" + relative(root, fileURLToPath(import.meta.resolve(specifier))).replaceAll(${JSON.stringify(sep)}, "/")
      ]))));
    `),
    );
    const checkTypes = (name: string, lib: string, source: string) => {
      writeFileSync(join(temporary, name), source);
      execFileSync(
        process.execPath,
        [
          resolve("node_modules/typescript/bin/tsc"),
          "--module",
          "NodeNext",
          "--target",
          "ES2022",
          "--lib",
          lib,
          "--strict",
          "--noEmit",
          name,
        ],
        { cwd: temporary },
      );
    };
    checkTypes(
      "core.mts",
      "ES2022",
      `
      import { compileScene, type Scene } from "keyviz/core";
      import { fitViewport } from "keyviz/geometry";
      import { createKeyboard, type Keyboard, type Snapshot } from "keyviz/controller";
      export const inspect = (keyboard: Keyboard): Snapshot => keyboard.getSnapshot();
      export { createKeyboard };
      export const fit = (scene: Scene) => fitViewport(scene.bounds, { width: 260, height: 160 });
      export { compileScene };
    `,
    );
    checkTypes(
      "renderer.mts",
      "ES2022,DOM",
      `
      import type { Scene } from "keyviz/core";
      import { SvgRenderer } from "keyviz/renderers/svg";
      import { HtmlRenderer, type KeyEvent } from "keyviz/renderers/html";
      import type { Keyboard } from "keyviz/controller";
      import { attach, type Renderer } from "keyviz/viewer";
      export function attachHtml(keyboard: Keyboard, host: HTMLElement, view: Renderer = new HtmlRenderer()) {
        return attach(keyboard, view, host, { interactive: true });
      }
      export function mount(host: HTMLElement, scene: Scene, onEvent: (event: KeyEvent) => void) {
        for (const view of [new SvgRenderer(), new HtmlRenderer()])
          view.mount(host, scene, { interactive: true, onEvent });
      }
    `,
    );
    const css = imports["keyviz/renderers/html.css"]!;
    const markup = readFileSync("tests/consumer/html.html", "utf8")
      .replace("__CSS__", css)
      .replace("__IMPORT_MAP__", JSON.stringify({ imports }));
    server.on("request", (request, response) => {
      const { pathname } = new URL(request.url!, "http://127.0.0.1");
      if (pathname === "/") {
        response
          .writeHead(200, { "Content-Type": "text/html; charset=utf-8" })
          .end(markup);
        return;
      }
      const file = resolve(packageDir, "." + pathname);
      if (file.startsWith(dist + sep) && /\.(js|css)$/.test(file)) {
        try {
          const bytes = readFileSync(file);
          response
            .writeHead(200, {
              "Content-Type": file.endsWith(".css")
                ? "text/css"
                : "text/javascript",
            })
            .end(bytes);
          return;
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
        }
      }
      response.writeHead(404).end();
    });
    await new Promise<void>((listening) =>
      server.listen(0, "127.0.0.1", listening),
    );
    const address = server.address();
    if (!address || typeof address === "string")
      throw new Error("Expected a local HTTP port");
    const url = `http://127.0.0.1:${address.port}`;
    const responses = new Map<string, string>();
    const errors: string[] = [];
    await page.route("**/*", (route) => {
      if (new URL(route.request().url()).origin === url)
        return route.continue();
      errors.push(`Unexpected request: ${route.request().url()}`);
      return route.abort();
    });
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    page.on("response", (response) => {
      if (!response.ok()) errors.push(`${response.status()} ${response.url()}`);
      responses.set(
        new URL(response.url()).pathname,
        response.headers()["content-type"]!,
      );
    });
    expect((await page.goto(url))?.ok()).toBe(true);
    expect(errors).toEqual([]);
    const key = page.getByRole("button", { name: "Test key" });
    await expect(key).toHaveAttribute("type", "button");
    await expect(key).toHaveCSS("position", "absolute");
    await expect(key).toHaveCSS("min-height", "0px");
    await expect(key).toHaveCSS("border-top-width", "0px");
    await expect(page.locator("#outside")).toHaveCSS("min-height", "240px");
    await key.click();
    await expect(page.locator("output")).toHaveText("key · pointer · 1");
    await key.press("Space");
    await expect(page.locator("output")).toHaveText("key · keyboard · 2");
    await expect(key).toHaveAttribute("aria-pressed", "true");
    await key.press("Escape");
    await expect(key).toHaveAttribute("aria-pressed", "false");
    await expect(key).toBeFocused();
    await page.locator("#outside").click();
    await expect(key).toHaveCount(0);
    await expect(page.locator("#outside")).toBeVisible();
    for (const entry of ["keyviz/controller", "keyviz/viewer"])
      expect(responses.get(imports[entry]!)).toBe("text/javascript");
    expect(responses.get(css)).toBe("text/css");
    expect(responses.get(imports["keyviz/renderers/html"]!)).toBe(
      "text/javascript",
    );
    expect(responses.get("/dist/renderers/html-drawing.js")).toBe(
      "text/javascript",
    );
    expect(responses.get("/dist/renderers/dom-mount.js")).toBe(
      "text/javascript",
    );
    expect([...responses.keys()].some((path) => path.includes("/svg"))).toBe(
      false,
    );
    expect(errors).toEqual([]);
    for (const path of [
      "/package.json",
      "/src/renderers/html.ts",
      "/dist/renderers/html.d.ts",
      "/expo/index.html",
    ])
      expect((await page.request.get(url + path)).status()).toBe(404);
  } finally {
    server.closeAllConnections();
    if (server.listening)
      await new Promise<void>((closed) => server.close(() => closed()));
    rmSync(temporary, { recursive: true, force: true });
  }
});
