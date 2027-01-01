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
  "keyviz/controls",
  "keyviz/controls.css",
  "keyviz/viewer",
  "keyviz/renderers/html",
  "keyviz/renderers/html.css",
  "keyviz/renderers/svg",
];
const npmPath = process.env.npm_execpath;
const npm = (...args: string[]) =>
  execFileSync(
    npmPath ? process.execPath : "npm",
    [...(npmPath ? [npmPath] : []), ...args],
    { encoding: "utf8" },
  );

test("packed viewer, controls and both viewport-capable renderers work unbundled over HTTP", async ({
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
    expect(manifest.sideEffects).toEqual([
      "./dist/renderers/html.css",
      "./dist/controls/controls.css",
    ]);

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
      const { KeyvizError, createState, reduceState, compileScene } = await import("keyviz/core");
      const input = { layout: {
        schemaVersion: 1, units: "u", id: "test", name: "Test", defaultLayout: "main",
        layouts: [{ id: "main", elements: [
          { id: "key", kind: "key", pose: { x: 0, y: 0 }, shape: { type: "rect", w: 1, h: 1 } }
        ] }]
      } };
      const initial = createState(input);
      const selected = reduceState(initial, { type: "select", ids: ["key"] });
      assert.equal(compileScene(initial).elements[0].selected, false);
      assert.equal(compileScene(selected).elements[0].selected, true);
      assert(files.some(url => url.endsWith("/core/index.js")));
      assert(!files.some(url => /\\/(renderers|adapters|controller|controls|viewer)\\//.test(url) || url.endsWith(".css")), files.join("\\n"));
      files.length = 0;
      const { createRegistry, nativeAdapter, parseLayout } = await import("keyviz/adapters");
      assert(files.some(url => url.endsWith("/adapters/index.js")));
      assert(!files.some(url => /\\/(qmk\\.js|compact\\.js|renderers\\/|controller\\/|controls\\/|viewer\\/)/.test(url) || url.endsWith(".css")), files.join("\\n"));
      const source = { layouts: { LAYOUT_test: { layout: [{ x: 0, y: 0 }] } } };
      assert.deepEqual(createRegistry().adapters.map(({ id }) => id), ["native"]);
      assert.equal(parseLayout(JSON.stringify(input.layout)).ok, true);
      assert.equal(parseLayout(source).ok, false);
      files.length = 0;
      const { qmkAdapter } = await import("keyviz/adapters/qmk");
      assert(files.some(url => url.endsWith("/adapters/qmk.js")));
      assert.equal(parseLayout(source).ok, false);
      const registry = createRegistry([nativeAdapter, qmkAdapter]);
      const parsed = parseLayout(JSON.stringify(source), { registry, format: "qmk" });
      assert.equal(parsed.ok, true);
      assert.equal(parsed.value.defaultLayout, "LAYOUT_test");
      assert.equal(parsed.value.layouts[0].elements[0].source.path, "/layouts/LAYOUT_test/layout/0");
      assert.deepEqual(parseLayout(source, { registry }), parsed);
      files.length = 0;
      const { createKeyboard } = await import("keyviz/controller");
      const keyboard = createKeyboard(input);
      assert.equal(keyboard.getSnapshot().revision, 0);
      keyboard.select(["key"]);
      assert.deepEqual(keyboard.getSnapshot().scene, compileScene(selected));
      assert.equal(keyboard.exportScene().elements[0].selected, false);
      assert(files.some(url => url.endsWith("/controller/index.js")));
      assert(!files.some(url => /\\/(renderers|adapters|controls|viewer)\\//.test(url) || url.endsWith(".css")), files.join("\\n"));
      await assert.rejects(import("keyviz/controller/attached-views"), { code: "ERR_PACKAGE_PATH_NOT_EXPORTED" });
      await assert.rejects(import("keyviz/controller/disposal"), { code: "ERR_PACKAGE_PATH_NOT_EXPORTED" });
      await assert.rejects(import("keyviz/controls/options"), { code: "ERR_PACKAGE_PATH_NOT_EXPORTED" });
      files.length = 0;
      const { attach, createViewer, connectSystemColorMode } = await import("keyviz/viewer");
      assert.equal(typeof attach, "function");
      assert.equal(typeof createViewer, "function");
      assert.equal(typeof connectSystemColorMode, "function");
      assert(!files.some(url => /\\/(renderers|adapters)\\//.test(url) || url.endsWith(".css")), files.join("\\n"));
      const { LayerSelector, ColorModeToggle, ThemeSelector } = await import("keyviz/controls");
      assert.equal(typeof LayerSelector, "function");
      assert.equal(typeof ColorModeToggle, "function");
      assert.equal(typeof ThemeSelector, "function");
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
    runNode(`
      import assert from "node:assert/strict";
      import { registerHooks } from "node:module";
      const files = [];
      registerHooks({ load(url, context, next) { files.push(url); return next(url, context); } });
      await import("keyviz/renderers/html");
      await import("keyviz/renderers/svg");
      assert(!files.some(url => /\\/(controller|controls|viewer)\\//.test(url) || url.endsWith(".css")), files.join("\\n"));
    `);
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
      import { compileScene, createState, reduceState, type KeyboardState, type AppearanceInput, type Metrics, type Paint, type Scene } from "keyviz/core";
      import { fitViewport, type Viewport, type ViewportControls } from "keyviz/geometry";
      import { createRegistry, nativeAdapter, parseLayout, type AdapterRegistry, type LayoutParseResult } from "keyviz/adapters";
      import { qmkAdapter } from "keyviz/adapters/qmk";
      const registry: AdapterRegistry = createRegistry([nativeAdapter, qmkAdapter]);
      export const importLayout = (source: unknown): LayoutParseResult => parseLayout(source, { registry });
      export const inspectViewport = (controls: ViewportControls): Viewport => controls.getViewport();
      import { createKeyboard, type Keyboard, type Snapshot } from "keyviz/controller";
      export const inspect = (keyboard: Keyboard): Snapshot => keyboard.getSnapshot();
      export { createKeyboard };
      export const fit = (scene: Scene) => fitViewport(scene.bounds, { width: 260, height: 160 });
      export { compileScene, createState };
      export function checkStateOwnership(keyboard: Keyboard, state: KeyboardState) {
        // @ts-expect-error The shared snapshot has no transient view state.
        void keyboard.getSnapshot().state.highlights;
        // @ts-expect-error A controller cannot set synthetic focus.
        keyboard.setFocus("key");
        // @ts-expect-error A managed patch cannot set highlights.
        keyboard.configure({ highlights: [] });
        // @ts-expect-error Controller construction only accepts shared options.
        createKeyboard({ layout: state.layout, highlights: [] });
        return reduceState(state, { type: "setFocus", id: "key" });
      }
      export function checkFlatAppearance(keyboard: Keyboard, snapshot: Snapshot, metrics: Metrics, paint: Paint) {
        // @ts-expect-error Flat-only drawing has no appearance style option.
        const input: AppearanceInput = { style: "flat" };
        // @ts-expect-error There is no style in the snapshot.
        void snapshot.appearance.style;
        // @ts-expect-error There is no style setter.
        keyboard.setStyle("flat");
        // @ts-expect-error The theme has no depth metric.
        void metrics.bevel;
        // @ts-expect-error The scene has no depth paint field.
        void paint.bevel;
        return input;
      }
    `,
    );
    checkTypes(
      "renderer.mts",
      "ES2022,DOM",
      `
      import type { Highlight, Scene, Theme } from "keyviz/core";
      import type { ViewportControls } from "keyviz/geometry";
      import { SvgRenderer } from "keyviz/renderers/svg";
      import { HtmlRenderer, type KeyEvent } from "keyviz/renderers/html";
      import type { Keyboard } from "keyviz/controller";
      import { attach, connectSystemColorMode, createViewer, type Attachment, type Renderer, type Viewer, type ViewerOptions } from "keyviz/viewer";
      import { ColorModeToggle, LayerSelector, ThemeSelector, type Control, type ControlOptions, type LayerOptions, type ThemeOptions } from "keyviz/controls";
      export function withControls(options: ViewerOptions, host: HTMLElement, themes: readonly Theme[], groups: readonly Highlight[]) {
        const viewer: Viewer = createViewer(options);
        // @ts-expect-error View highlights are set on the mounted viewer, not in ViewerOptions.
        createViewer({ ...options, highlights: groups });
        const disconnect = connectSystemColorMode(viewer.keyboard);
        const controlOptions: ControlOptions = { label: "Mode" };
        const layerOptions: LayerOptions = { presentation: "buttons" };
        const themeOptions: ThemeOptions = { themes };
        const controls: Control[] = [new ColorModeToggle(viewer.keyboard, controlOptions),
          new LayerSelector(viewer.keyboard, layerOptions), new ThemeSelector(viewer.keyboard, themeOptions)];
        viewer.mount(host);
        viewer.setHighlights(groups);
        viewer.setPressed([]);
        for (const control of controls) control.mount(host);
        return () => { for (const control of controls.reverse()) control.dispose(); disconnect(); viewer.dispose(); };
      }
      export function attachHtml(keyboard: Keyboard, host: HTMLElement, view: Renderer = new HtmlRenderer()) {
        const attachment: Attachment = attach(keyboard, view, host, { interactive: true });
        attachment.setHighlights([]);
        attachment.setPressed([]);
        const cleanup: () => void = attachment;
        return cleanup;
      }
      export function mount(host: HTMLElement, scene: Scene, onEvent: (event: KeyEvent) => void) {
        for (const view of [new SvgRenderer(), new HtmlRenderer()]) {
          view.mount(host, scene, { interactive: true, onEvent });
          const camera: ViewportControls = view;
          camera.setZoom(2, { x: 30, y: 40 });
          camera.panBy(10, -5);
          camera.fitKeys(["key"], { padding: 0 });
          camera.cropTo({ minX: 0, minY: 0, maxX: 1, maxY: 1 });
          camera.setVisibleKeys(["key"]);
          // @ts-expect-error Viewports are immutable snapshots.
          camera.getViewport().pan.x = 0;
          camera.resetViewport();
        }
      }
    `,
    );
    const css = imports["keyviz/renderers/html.css"]!;
    const controlsCss = imports["keyviz/controls.css"]!;
    const markup = readFileSync("tests/consumer/html.html", "utf8")
      .replace("__CSS__", css)
      .replace("__IMPORT_MAP__", JSON.stringify({ imports }));
    const svgMarkup = `<!doctype html><link rel="icon" href="data:,"><script type="importmap">${JSON.stringify({ imports })}</script><div id="svg" style="width:260px;height:160px"></div>`;
    const markupWithControls = readFileSync(
      "tests/consumer/controls.html",
      "utf8",
    )
      .replace("__CSS__", css)
      .replace("__CONTROLS_CSS__", controlsCss)
      .replace("__IMPORT_MAP__", JSON.stringify({ imports }));
    const controlsModule = readFileSync("tests/consumer/controls.js");
    server.on("request", (request, response) => {
      const { pathname } = new URL(request.url!, "http://127.0.0.1");
      if (
        pathname === "/" ||
        pathname === "/controls.html" ||
        pathname === "/svg.html"
      ) {
        response
          .writeHead(200, { "Content-Type": "text/html; charset=utf-8" })
          .end(
            pathname === "/"
              ? markup
              : pathname === "/svg.html"
                ? svgMarkup
                : markupWithControls,
          );
        return;
      }
      if (pathname === "/controls-consumer.js") {
        response
          .writeHead(200, { "Content-Type": "text/javascript" })
          .end(controlsModule);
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
    const keyBox = (await key.boundingBox())!;
    await page.getByRole("button", { name: "Hide all keys" }).click();
    await expect(key).toHaveCount(0);
    await page.mouse.click(
      keyBox.x + keyBox.width / 2,
      keyBox.y + keyBox.height / 2,
    );
    await expect(page.locator("output")).toHaveText("key · keyboard · 2");
    await page.getByRole("button", { name: "Reset camera" }).click();
    await expect(key).toHaveAttribute("aria-pressed", "false");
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
    expect(responses.has(controlsCss)).toBe(false);

    responses.clear();
    expect((await page.goto(url + "/controls.html"))?.ok()).toBe(true);
    const sidebar = page.getByRole("combobox", { name: "Sidebar layer" });
    const layer = page.getByRole("combobox", { name: "Layer", exact: true });
    await expect(layer).toHaveValue("base");
    await expect(sidebar).toHaveCSS("background-color", "rgb(255, 220, 235)");
    await expect(layer).not.toHaveCSS("background-color", "rgb(255, 220, 235)");
    const primary = page.locator("#host button[data-key-id]");
    const peer = page.locator("#peer button[data-key-id]");
    await expect(primary).toHaveAccessibleName("A");
    await expect(peer).toHaveAccessibleName("A");
    await expect(primary).toHaveAccessibleDescription("Physical mark");
    await expect(peer).not.toHaveAttribute("aria-description");
    await primary.focus();
    const ring = (key: typeof primary) =>
      key.locator("..").locator('[data-part="focus"]');
    await expect(ring(primary)).toBeVisible();
    await expect(ring(peer)).toBeHidden();
    await peer.focus();
    await expect(ring(primary)).toBeHidden();
    await expect(ring(peer)).toBeVisible();
    await expect(page.locator("output")).toHaveText("No layer change");
    await sidebar.selectOption("nav");
    await expect(layer).toHaveValue("nav");
    await expect(primary).toHaveAccessibleName("Home");
    await expect(peer).toHaveAccessibleName("Home");
    await expect(primary).toHaveAccessibleDescription("Physical mark");
    await expect(peer).toHaveAccessibleDescription("Navigation mark");
    await expect(page.locator("output")).toHaveText("nav · 1");
    await layer.selectOption("nav");
    await expect(page.locator("output")).toHaveText("nav · 1");
    await page.getByRole("button", { name: "Dispose example" }).click();
    await expect(page.getByRole("combobox")).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Home", exact: true }),
    ).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Dispose example" }),
    ).toBeVisible();
    expect(responses.get(controlsCss)).toBe("text/css");
    expect(responses.get(imports["keyviz/controls"]!)).toBe("text/javascript");
    expect([...responses.keys()].some((path) => path.includes("/svg"))).toBe(
      false,
    );
    expect(errors).toEqual([]);
    responses.clear();
    expect((await page.goto(url + "/svg.html"))?.ok()).toBe(true);
    const packedSvg = await page.evaluate(async () => {
      const svgEntry = "keyviz/renderers/svg";
      const coreEntry = "keyviz/core";
      const { SvgRenderer } = (await import(
        svgEntry
      )) as typeof import("../../src/renderers/svg.js");
      const { createState, reduceState, compileScene } = (await import(
        coreEntry
      )) as typeof import("../../src/core/index.js");
      const host = createState({
        layout: {
          schemaVersion: 1,
          id: "pair",
          name: "Pair",
          units: "u",
          defaultLayout: "main",
          layouts: [
            {
              id: "main",
              elements: [
                {
                  id: "left",
                  kind: "key",
                  pose: { x: 0, y: 0 },
                  shape: { type: "rect", w: 1, h: 1 },
                },
                {
                  id: "right",
                  kind: "key",
                  pose: { x: 1, y: 0 },
                  shape: { type: "rect", w: 1, h: 1 },
                },
              ],
            },
          ],
        },
      });
      const renderer = new SvgRenderer();
      renderer.mount(
        document.querySelector<HTMLElement>("#svg")!,
        compileScene(host),
        { interactive: true },
      );
      // A host-owned transition is sufficient to update the mounted view.
      const selected = reduceState(host, { type: "select", ids: ["left"] });
      renderer.update(compileScene(selected));
      renderer.cropTo({ minX: 0.5, minY: 0, maxX: 1, maxY: 1 });
      const viewport = renderer.getViewport();
      return {
        viewport,
        frozen: Object.isFrozen(viewport) && Object.isFrozen(viewport.crop),
      };
    });
    expect(packedSvg.frozen).toBe(true);
    expect(packedSvg.viewport.crop).toEqual({
      minX: 0.5,
      minY: 0,
      maxX: 1,
      maxY: 1,
    });
    await expect(page.locator("#svg").getByRole("button")).toHaveCount(1);
    await expect(page.locator('#svg [data-key-id="left"]')).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(page.locator('#svg [data-key-id="right"]')).toBeHidden();
    expect(responses.get(imports["keyviz/renderers/svg"]!)).toBe(
      "text/javascript",
    );
    expect(responses.get(imports["keyviz/core"]!)).toBe("text/javascript");
    expect(
      [...responses.keys()].filter((path) =>
        /\/(adapters|controller|controls|viewer)\/|\.css$/.test(path),
      ),
    ).toEqual([]);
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
