import { expect, test, type Locator, type Page } from "@playwright/test";
import type { Keyboard } from "../../src/controller/index.js";
import type { Theme } from "../../src/core/index.js";
import layout from "../../docs/examples/layout.json" with { type: "json" };
import keymap from "../../docs/examples/keymap.json" with { type: "json" };

const url = "http://127.0.0.1:4174/appearance-test.html";
type Harness = typeof window & { keyboard: Keyboard; theme: Theme };

async function open(page: Page) {
  await page.route(url, (route) =>
    route.fulfill({
      contentType: "text/html",
      body: `<!doctype html>
      <link rel="stylesheet" href="/lib/html.css">
      <script type="importmap">{"imports":{
        "keyviz/adapters":"/lib/adapters.js", "keyviz/core":"/lib/core.js", "keyviz/controller":"/lib/controller.js",
        "keyviz/viewer":"/lib/viewer.js", "keyviz/renderers/svg":"/lib/svg.js",
        "keyviz/renderers/html":"/lib/html.js"
      }}</script>
      <button id="host-control">Host control</button>
      <div id="svg" style="width:530px;height:380px"></div>
      <div id="html" style="width:530px;height:380px"></div>`,
    }),
  );
  await page.goto(url);
  await page.evaluate(
    async ({ layout, keymap }) => {
      const adapters = "keyviz/adapters",
        core = "keyviz/core",
        controller = "keyviz/controller",
        viewer = "keyviz/viewer";
      const svg = "keyviz/renderers/svg",
        html = "keyviz/renderers/html";
      const { themes } = (await import(
        core
      )) as typeof import("../../src/core/index.js");
      const { createKeyboard } = (await import(
        controller
      )) as typeof import("../../src/controller/index.js");
      const { attach } = (await import(
        viewer
      )) as typeof import("../../src/viewer/index.js");
      const { SvgRenderer } = (await import(
        svg
      )) as typeof import("../../src/renderers/svg.js");
      const { HtmlRenderer } = (await import(
        html
      )) as typeof import("../../src/renderers/html.js");
      const { parseNative, parseKeymap } = (await import(
        adapters
      )) as typeof import("../../src/adapters/index.js");
      const physical = parseNative(layout);
      if (!physical.ok) throw new Error("Invalid paired layout");
      const map = parseKeymap(keymap, physical.value);
      if (!map.ok) throw new Error("Invalid paired map");
      const keyboard = createKeyboard({
        layout: physical.value,
        keymap: map.value,
        appearance: {
          overrides: [{ layout: "demo", id: "k1", role: "accent" }],
        },
      });
      attach(
        keyboard,
        new SvgRenderer(),
        document.querySelector<HTMLElement>("#svg")!,
        { interactive: true, selectOnActivate: true },
      );
      attach(
        keyboard,
        new HtmlRenderer(),
        document.querySelector<HTMLElement>("#html")!,
        { interactive: true, selectOnActivate: true },
      );
      const change = (palette: Theme["light"], fill: string) => ({
        ...palette,
        roles: { ...palette.roles, accent: { ...palette.roles.accent, fill } },
      });
      const theme = {
        ...themes.default,
        id: "custom",
        light: change(themes.default.light, "#005A3C"),
        dark: change(themes.default.dark, "#B8EAC1"),
      };
      Object.assign(window, { keyboard, theme });
    },
    { layout, keymap },
  );
}

function key(view: Locator, id: string) {
  return view.locator(`[data-key-id="${id}"]`);
}

async function pixels(
  view: Locator,
  points: readonly (readonly [number, number])[],
) {
  const image = (await view.screenshot({ scale: "css" })).toString("base64");
  return view.evaluate(
    async (_, { image, points }) => {
      const png = new Image();
      png.src = `data:image/png;base64,${image}`;
      await png.decode();
      const canvas = document.createElement("canvas");
      canvas.width = png.width;
      canvas.height = png.height;
      const context = canvas.getContext("2d")!;
      context.drawImage(png, 0, 0);
      return points.map(([x, y]) =>
        [...context.getImageData(x, y, 1, 1).data].slice(0, 3),
      );
    },
    { image, points },
  );
}

// Project independently from the paired frame: 100 px/u, board origin at (65, 15).
const capProbes = [
  [35, 46], // k1: center of the upper face, clear of the two legends
  [465, 108], // knob: the band follows its circle
  [35, 358], // space: the band follows its rectangular face
  [179, 56], // Enter upper arm, away from the stroke and text
  [465, 373], // board background
] as const;

test("C05 keeps geometry and focused keys while repainting both attached renderers atomically", async ({
  page,
}) => {
  await open(page);
  const views = [page.locator("#svg"), page.locator("#html")];
  const keys = page.locator("[data-key-id]");
  const reference = await keys.elementHandles();
  const root = page.locator("html");
  const scope = await root.evaluate((node) => node.outerHTML.split(">")[0]);
  const host = page.locator("#host-control");
  const hostStyle = await host.evaluate((node) => [
    getComputedStyle(node).backgroundColor,
    getComputedStyle(node).color,
  ]);
  const svgKey = key(views[0]!, "k1");
  await svgKey.focus();
  await page.keyboard.press("Space");
  const start = await page.evaluate(() => {
    const { keyboard } = window as Harness;
    const { scene } = keyboard.getSnapshot();
    return {
      bounds: scene.bounds,
      contentBounds: scene.contentBounds,
      elements: scene.elements.map(
        ({ id, outline, transform, worldBounds }) => ({
          id,
          outline,
          transform,
          worldBounds,
        }),
      ),
    };
  });

  for (const view of views) {
    expect((await pixels(view, capProbes)).slice(0, 3)).toEqual([
      [36, 85, 166],
      [55, 67, 83],
      [255, 255, 255],
    ]);
  }
  await page.evaluate(() => {
    const { keyboard, theme } = window as Harness;
    keyboard.setTheme(theme);
    keyboard.setStyle("keycap");
  });
  for (const view of views) {
    // k1 is selected, so sample the unselected circle to identify the bevel.
    const result = await pixels(view, capProbes);
    expect(result.slice(1)).toEqual([
      [83, 98, 118],
      [83, 98, 118],
      [255, 255, 255],
      [245, 246, 248],
    ]);
    await expect(key(view, "k1")).toHaveAttribute("aria-pressed", "true");
  }
  await page.evaluate(() => {
    const { keyboard, theme } = window as Harness;
    keyboard.setTheme({
      ...theme,
      light: {
        ...theme.light,
        roles: {
          ...theme.light.roles,
          accent: { fill: "#6D245C", text: "#FFFFFF" },
        },
      },
    });
  });
  for (const view of views)
    expect(await pixels(view, [[35, 46]])).toEqual([[109, 36, 92]]);

  const result = await page.evaluate(() => {
    const { keyboard, theme } = window as Harness;
    const revision = keyboard.getSnapshot().revision;
    const seen: number[] = [];
    const unsubscribe = keyboard.subscribe((next) => seen.push(next.revision));
    keyboard.configure({ layer: "nav", appearance: { colorMode: "dark" } });
    const valid = keyboard.getSnapshot();
    let rejected: unknown;
    try {
      keyboard.configure({
        layer: "base",
        appearance: {
          theme: { ...theme, light: { ...theme.light, background: "invalid" } },
          style: "flat",
        },
      });
    } catch (error) {
      rejected = (
        error as { diagnostics: { code: string; path: string }[] }
      ).diagnostics.map(({ code, path }) => [code, path]);
    }
    unsubscribe();
    const { scene } = valid;
    return {
      notifications: seen.map((next) => next - revision),
      rejected,
      rolledBack: keyboard.getSnapshot() === valid,
      geometry: {
        bounds: scene.bounds,
        contentBounds: scene.contentBounds,
        elements: scene.elements.map(
          ({ id, outline, transform, worldBounds }) => ({
            id,
            outline,
            transform,
            worldBounds,
          }),
        ),
      },
      overrides: valid.appearance.overrides,
    };
  });
  expect(result).toEqual({
    notifications: [1],
    rejected: [["INVALID_APPEARANCE", "/appearance/theme/light/background"]],
    rolledBack: true,
    geometry: start,
    overrides: [{ layout: "demo", id: "k1", role: "accent" }],
  });
  for (const view of views) {
    expect(await pixels(view, capProbes)).toEqual([
      [184, 234, 193],
      [167, 180, 198],
      [167, 180, 198],
      [50, 58, 69],
      [21, 25, 31],
    ]);
    await expect(key(view, "k1")).toHaveAccessibleName("Home");
    await expect(key(view, "k1")).toHaveAttribute("aria-pressed", "true");
  }
  for (const [index, node] of reference.entries()) {
    expect(
      await keys
        .nth(index)
        .evaluate((current, original) => current === original, node),
    ).toBe(true);
    await node.dispose();
  }
  await expect(svgKey).toBeFocused();
  expect(await root.evaluate((node) => node.outerHTML.split(">")[0])).toBe(
    scope,
  );
  expect(
    await host.evaluate((node) => [
      getComputedStyle(node).backgroundColor,
      getComputedStyle(node).color,
    ]),
  ).toEqual(hostStyle);
  // The same hand-projected points hit the physical outlines in both styles.
  for (const style of ["keycap", "flat"] as const) {
    await page.evaluate(
      (style) => (window as Harness).keyboard.setStyle(style),
      style,
    );
    for (const view of views) {
      await view.scrollIntoViewIfNeeded();
      const { x, y } = (await view.boundingBox())!;
      for (const [dx, dy, id] of [
        [465, 65, "encoder-0"], // Circle center.
        [16, 65, "k1"], // Inset gap still hits the first key.
        [137, 174, "k1"], // ISO notch misses; selection stays on the first key.
        [152, 120, "k2"], // ISO lip hits Enter.
        [421, 21, "k2"], // Circle corner misses; selection stays on Enter.
      ] as const) {
        await page.mouse.click(x + dx, y + dy);
        await expect(key(view, id)).toHaveAttribute("aria-pressed", "true");
      }
    }
  }
});

test("hover and press change paint, while selection and focus remain distinct", async ({
  page,
}) => {
  await open(page);
  await page.evaluate(() => (window as Harness).keyboard.setStyle("keycap"));
  for (const backend of ["svg", "html"]) {
    const view = page.locator(`#${backend}`);
    const circle = key(view, "encoder-0");
    await view.scrollIntoViewIfNeeded();
    const { x, y } = (await view.boundingBox())!;
    const rest = await pixels(view, [
      [465, 108],
      [465, 21],
    ]);
    expect(rest).toEqual([
      [83, 98, 118],
      [55, 67, 83],
    ]);
    await page.mouse.move(x + 465, y + 65);
    expect(await pixels(view, [[465, 21]])).toEqual([[83, 98, 118]]);
    await page.mouse.down();
    expect(await pixels(view, [[465, 108]])).toEqual([[55, 67, 83]]);
    await page.mouse.up();
    expect(
      await pixels(view, [
        [465, 108],
        [465, 21],
      ]),
    ).toEqual([
      [146, 45, 0],
      [146, 45, 0],
    ]);
    await circle.focus();
    await expect(circle).toBeFocused();
    await expect(circle).toHaveAttribute("aria-pressed", "true");
    await expect(
      (backend === "svg" ? circle : circle.locator("..")).locator(
        "[data-part=focus]",
      ),
    ).toHaveCSS("visibility", "visible");
    await page.evaluate(() => (window as Harness).keyboard.select([]));
    await page.mouse.move(0, 0);
  }
});

test("forced colors retain visible body outlines, literal labels, selection and focus", async ({
  page,
}) => {
  await open(page);
  await page.emulateMedia({ forcedColors: "active" });
  test.skip(
    !(await page.evaluate(() => matchMedia("(forced-colors: active)").matches)),
    "Browser does not emulate forced colors",
  );
  const system = await page.evaluate(() => {
    const probe = document.createElement("span");
    probe.style.forcedColorAdjust = "none";
    document.body.append(probe);
    const resolve = (color: string) => {
      probe.style.color = color;
      return getComputedStyle(probe).color;
    };
    const values = {
      face: resolve("ButtonFace"),
      text: resolve("ButtonText"),
      selection: resolve("Highlight"),
      backing: resolve("Canvas"),
    };
    probe.remove();
    return values;
  });
  await page.evaluate(() => {
    const { keyboard } = window as Harness;
    keyboard.configure({ appearance: { style: "keycap", colorMode: "dark" } });
  });
  await key(page.locator("#html"), "k2").focus();
  await page.keyboard.press("Space");
  for (const backend of ["svg", "html"]) {
    const view = page.locator(`#${backend}`);
    const enter = key(view, "k2");
    const slot = backend === "svg" ? enter : enter.locator("..");
    const focus = slot.locator('[data-part="focus"]');
    await expect(focus).toHaveCSS("visibility", "visible");
    await expect(enter).toHaveAttribute("aria-pressed", "true");
    await expect(enter).toHaveAccessibleName("Enter");
    if (backend === "svg") {
      await expect(enter.locator("[data-part=body]")).toHaveCSS(
        "fill",
        system.face,
      );
      await expect(enter.locator("text")).toHaveCSS("fill", system.text);
      await expect(enter.locator("[data-part=edge]")).toHaveCSS(
        "stroke",
        system.selection,
      );
      await expect(focus).toHaveCSS("stroke", system.selection);
      await expect(slot.locator("[data-part=focus-backing]")).toHaveCSS(
        "stroke",
        system.backing,
      );
    } else {
      await expect(enter.locator(".keyviz-html-face")).toHaveCSS(
        "background-color",
        system.face,
      );
      await expect(enter.locator("[data-part=legend] span")).toHaveCSS(
        "color",
        system.text,
      );
      await expect(
        enter.locator(".keyviz-html-polygon-edge").first(),
      ).toHaveCSS("background-color", system.selection);
      await expect(
        focus.locator(".keyviz-html-polygon-edge").first(),
      ).toHaveCSS("background-color", system.selection);
      await expect(
        slot
          .locator("[data-part=focus-backing] .keyviz-html-polygon-edge")
          .first(),
      ).toHaveCSS("background-color", system.backing);
    }
    expect(
      await pixels(view, [
        [465, 108],
        [465, 373],
      ]),
    ).toEqual(
      [system.face, system.backing].map((color) =>
        color.match(/\d+/g)?.map(Number),
      ),
    );
  }
  await expect(key(page.locator("#html"), "k2")).toBeFocused();
  await page.emulateMedia({ forcedColors: "none" });
  expect(await pixels(page.locator("#svg"), [[465, 108]])).toEqual([
    [167, 180, 198],
  ]);
});

test("the phone-size ISO contour paints selection inside its focus ring", async ({
  page,
}) => {
  await open(page);
  const views = page.locator("#svg, #html");
  await views.evaluateAll((nodes) => {
    for (const node of nodes)
      (node as HTMLElement).style.cssText = "width:281px;height:202px";
  });
  await page.evaluate(() => (window as Harness).keyboard.setStyle("keycap"));
  await key(views.first(), "k2").focus();
  await page.keyboard.press("Space");
  for (const view of await views.all()) {
    // At ~53 px/u this point is just inside the authored rotated top edge.
    // The focus backing must not cover the selected edge at small scales.
    const [[r, g, b] = []] = await pixels(view, [[104, 19]]);
    // The sloping edge is antialiased: look for the red selection, not blue focus or white backing.
    expect(r!).toBeGreaterThan(2 * g!);
    expect(g!).toBeGreaterThan(2 * b!);
  }
});
