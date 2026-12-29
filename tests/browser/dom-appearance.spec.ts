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
const faceProbes = [
  [35, 46], // k1: center of the upper face, clear of the two legends
  [465, 108], // knob: just inside the lower edge
  [35, 358], // space: just inside the lower edge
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
    expect(await pixels(view, faceProbes)).toEqual([
      [36, 85, 166],
      [55, 67, 83],
      [255, 255, 255],
      [255, 255, 255],
      [245, 246, 248],
    ]);
  }
  await page.evaluate(() => {
    const { keyboard, theme } = window as Harness;
    keyboard.setTheme(theme);
  });
  for (const view of views) {
    expect(await pixels(view, faceProbes)).toEqual([
      [0, 90, 60],
      [55, 67, 83],
      [255, 255, 255],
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
    const invalidPalette = {
      theme: { ...theme, light: { ...theme.light, background: "invalid" } },
    };
    const obsoleteStyle = { colorMode: "light" as const, style: "keycap" };
    const rejected = [invalidPalette, obsoleteStyle].map((appearance) => {
      try {
        keyboard.configure({ layer: "base", appearance });
      } catch (error) {
        return (
          error as { diagnostics: { code: string; path: string }[] }
        ).diagnostics.map(({ code, path }) => [code, path]);
      }
      return [];
    });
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
    rejected: [
      [["INVALID_APPEARANCE", "/appearance/theme/light/background"]],
      [["INVALID_APPEARANCE", "/appearance/style"]],
    ],
    rolledBack: true,
    geometry: start,
    overrides: [{ layout: "demo", id: "k1", role: "accent" }],
  });
  for (const view of views) {
    expect(await pixels(view, faceProbes)).toEqual([
      [184, 234, 193],
      [203, 213, 225],
      [50, 58, 69],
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
  // The same hand-projected points hit the physical outlines in both modes.
  for (const mode of ["light", "dark"] as const) {
    await page.evaluate(
      (mode) => (window as Harness).keyboard.setColorMode(mode),
      mode,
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
  await page.setViewportSize({ width: 1100, height: 820 });
  await open(page);
  for (const backend of ["svg", "html"]) {
    const view = page.locator(`#${backend}`);
    const circle = key(view, "encoder-0");
    await view.evaluate((node) => {
      (node as HTMLElement).style.cssText = "width:1060px;height:760px";
    });
    await view.scrollIntoViewIfNeeded();
    const { x, y } = (await view.boundingBox())!;
    // At 200 px/u the knob face runs from y=37 to y=223. Count exact
    // stroke pixels on both edges rather than assuming identical raster rounding.
    const rows = 12;
    const edgeProbes = [37, 222].flatMap((y, side) =>
      Array.from(
        { length: rows },
        (_, i) => [930, y + (side ? -i : i)] as const,
      ),
    );
    const edgeWidths = async () => {
      const colors = await pixels(view, edgeProbes);
      const isStroke = ([r, g, b]: number[]) =>
        r === 83 && g === 98 && b === 118;
      return [colors.slice(0, rows), colors.slice(rows)].map(
        (edge) => edge.filter(isStroke).length,
      );
    };
    const rest = await edgeWidths();
    await page.mouse.move(x + 930, y + 130);
    const hover = await edgeWidths();
    await page.mouse.down();
    const press = await edgeWidths();
    for (const [i, width] of rest.entries()) {
      expect(width).toBeGreaterThan(0);
      expect(hover[i]).toBeGreaterThan(width);
      expect(press[i]).toBeGreaterThan(hover[i]!);
    }
    expect(await pixels(view, [[930, 200]])).toEqual([[55, 67, 83]]);
    await page.mouse.up();
    expect(
      await pixels(view, [
        [930, 42],
        [930, 217],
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
    keyboard.setColorMode("dark");
  });
  await key(page.locator("#html"), "k2").focus();
  await page.keyboard.press("Space");
  for (const backend of ["svg", "html"]) {
    const view = page.locator(`#${backend}`);
    const enter = key(view, "k2");
    const slot = backend === "svg" ? enter : enter.locator("..");
    const focus = slot.locator('[data-part="focus"]');
    await expect(focus).toHaveCSS(
      "visibility",
      backend === "html" ? "visible" : "hidden",
    );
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
  await key(page.locator("#svg"), "k2").focus();
  await expect(
    key(page.locator("#svg"), "k2").locator('[data-part="focus"]'),
  ).toBeVisible();
  await expect(
    key(page.locator("#html"), "k2")
      .locator("..")
      .locator('[data-part="focus"]'),
  ).toBeHidden();
  await page.emulateMedia({ forcedColors: "none" });
  expect(await pixels(page.locator("#svg"), [[465, 108]])).toEqual([
    [203, 213, 225],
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
