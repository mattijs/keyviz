import { expect, test, type Page } from "@playwright/test";
import type { KeyEvent, SvgRenderer } from "../../src/renderers/svg.js";
import type { HtmlRenderer } from "../../src/renderers/html.js";
import type {
  Action,
  KeymapDocument,
  LayoutDocument,
} from "../../src/core/index.js";
import pairedLayout from "../../docs/examples/layout.json" with { type: "json" };
import pairedMap from "../../docs/examples/keymap.json" with { type: "json" };
import paired from "../../docs/examples/expectations.json" with { type: "json" };
import matrix from "../fixtures/synthetic/expectations.json" with { type: "json" };
import iso from "../fixtures/synthetic/f03/iso.native.json" with { type: "json" };
import stepped from "../fixtures/synthetic/f04/stepped.native.json" with { type: "json" };
import split from "../fixtures/synthetic/f06/split.native.json" with { type: "json" };
import pivot from "../fixtures/synthetic/f07/pivot.native.json" with { type: "json" };
import literal from "../fixtures/synthetic/f12/literal.native.json" with { type: "json" };
import viewport from "../fixtures/synthetic/f15/viewport.native.json" with { type: "json" };
import overlap from "../fixtures/synthetic/f17/overlap.native.json" with { type: "json" };
import { desktop } from "../fixtures/synthetic/f20/desktop.js";
import { alice } from "../fixtures/synthetic/f22/alice.js";
import { forty } from "../fixtures/synthetic/f23/forty.js";
import { jis } from "../fixtures/synthetic/f24/jis.js";
import { encoders } from "../fixtures/synthetic/f25/encoders.js";
import { portrait } from "../fixtures/synthetic/f27/portrait.js";

type Point = readonly number[];
type EventWindow = Window & {
  events: KeyEvent[];
  update: (action: Action) => void;
  renderer: SvgRenderer | HtmlRenderer;
  mountAgain: () => void;
  reverseOrder: () => void;
};
const origin = "http://127.0.0.1:4174";
const host = "#host";
const board = `${host} > [aria-label^="Keyboard:"]`;
const backends = ["SvgRenderer", "HtmlRenderer"] as const;
type Backend = (typeof backends)[number];

async function open(page: Page, backend: Backend) {
  await page.setViewportSize({ width: 1280, height: 800 });
  const url = origin + "/renderer-test.html";
  await page.route(url, (route) =>
    route.fulfill({
      contentType: "text/html",
      body: `
    <!doctype html><title>${backend} contract</title>
    ${backend === "HtmlRenderer" ? '<link rel="stylesheet" href="/lib/html.css">' : ""}
    <script type="importmap">{"imports":{"keyviz/core":"/lib/core.js","keyviz/adapters":"/lib/adapters.js","keyviz/renderers/svg":"/lib/svg.js","keyviz/renderers/html":"/lib/html.js"}}</script>
    <button id="before">Before</button>
    <div id="host" data-backend="${backend}" style="width:530px;height:380px"></div>
    <input id="after" aria-label="After">
  `,
    }),
  );
  await page.goto(url);
}

async function mount(
  page: Page,
  layout: object,
  keymap?: object,
  size = [530, 380],
) {
  await page.evaluate(
    async ({ layout, keymap, size }) => {
      const w = window as unknown as EventWindow;
      const adapters = "keyviz/adapters";
      const core = "keyviz/core";
      const container = document.querySelector<HTMLElement>("#host")!;
      const backend = container.dataset.backend!;
      const entry =
        backend === "SvgRenderer"
          ? "keyviz/renderers/svg"
          : "keyviz/renderers/html";
      const { parseNative, parseKeymap } = (await import(
        adapters
      )) as typeof import("../../src/adapters/index.js");
      const { createState, reduceState, compileScene } = (await import(
        core
      )) as typeof import("../../src/core/index.js");
      const Renderer = (await import(entry))[backend] as
        | typeof SvgRenderer
        | typeof HtmlRenderer;
      const native = parseNative(layout);
      if (!native.ok) throw new Error(JSON.stringify(native.diagnostics));
      const map = keymap && parseKeymap(keymap, native.value);
      if (map && !map.ok) throw new Error(JSON.stringify(map.diagnostics));
      let state = createState({
        layout: native.value,
        ...(map && { keymap: map.value }),
      });
      container.style.width = `${size[0]}px`;
      container.style.height = `${size[1]}px`;
      w.renderer?.dispose();
      const renderer = new Renderer();
      w.renderer = renderer;
      w.events = [];
      w.mountAgain = () =>
        renderer.mount(container, compileScene(state), {
          interactive: true,
          onEvent: (event) => w.events.push(event),
        });
      w.update = (action) => {
        state = reduceState(state, action);
        renderer.update(compileScene(state));
      };
      w.reverseOrder = () => {
        const scene = compileScene(state);
        renderer.update({ ...scene, elements: [...scene.elements].reverse() });
      };
      w.mountAgain();
    },
    { layout, keymap, size },
  );
}

async function settleResize(page: Page) {
  await page.evaluate(
    () =>
      new Promise<void>((done) => {
        requestAnimationFrame(() => requestAnimationFrame(() => done()));
      }),
  );
}

// Independent fit from authored bounds; never project probes using the DOM matrix under test.
function project(
  [minX, minY, maxX, maxY]: Point,
  [width, height]: Point,
  [x, y]: Point,
) {
  const w = maxX! - minX!;
  const h = maxY! - minY!;
  const scale = Math.min(width! / w, height! / h);
  return [
    (width! - w * scale) / 2 + (x! - minX!) * scale,
    (height! - h * scale) / 2 + (y! - minY!) * scale,
  ] as const;
}
const padded = ([x, y, r, b]: Point) => [
  x! - 0.15,
  y! - 0.15,
  r! + 0.15,
  b! + 0.15,
];

async function screenOrigin(page: Page) {
  return page.locator(board).evaluate((node) => {
    const { x, y } = node.getBoundingClientRect();
    return { x, y };
  });
}

async function events(page: Page, type?: KeyEvent["type"]) {
  return page.evaluate(
    (type) =>
      (window as unknown as EventWindow).events.filter(
        (event) => !type || event.type === type,
      ),
    type,
  );
}

async function pickCss(
  page: Page,
  [x, y]: Point,
  id: string | null,
  checkPoint?: Point,
) {
  const origin = await screenOrigin(page);
  const previous = (await events(page, "activate")).length;
  await page.mouse.click(origin.x + x!, origin.y + y!);
  const emitted = (await events(page, "activate")).slice(previous);
  expect(
    emitted.map(({ elementId }) => elementId),
    `CSS (${x}, ${y})`,
  ).toEqual(id ? [id] : []);
  if (id) {
    const event = emitted[0]!;
    expect(event.input).toBe("pointer");
    if (checkPoint) {
      expect(event.boardPoint?.x).toBeCloseTo(checkPoint[0]!, 2);
      expect(event.boardPoint?.y).toBeCloseTo(checkPoint[1]!, 2);
    }
  }
}

async function worldPicks(
  page: Page,
  bounds: Point,
  size: Point,
  picks: readonly { world: Point; id: string | null }[],
) {
  for (const { world, id } of picks)
    await pickCss(page, project(bounds, size, world), id);
}

async function landmarks(
  page: Page,
  id: string,
  local: readonly Point[],
  expected: readonly Point[],
  localWidth = 1,
  localOrigin: Point = [0, 0],
) {
  const points = await page.locator(board).evaluate(
    (root, { id, local, localOrigin, localWidth }) => {
      const key = [
        ...root.querySelectorAll<HTMLElement | SVGGElement>("[data-key-id]"),
      ].find((node) => node.dataset.keyId === id)!;
      const { x, y } = root.getBoundingClientRect();
      if (key instanceof SVGGElement) {
        const matrix = key.getScreenCTM()!;
        return local.map(([u, v]) => {
          const point = new DOMPoint(u, v).matrixTransform(matrix);
          return [point.x - x, point.y - y];
        });
      }
      // Use actual projected DOM positions, not the renderer's computed matrix.
      const marker = document.createElement("span");
      const unit = parseFloat(getComputedStyle(key).width) / localWidth;
      Object.assign(marker.style, {
        position: "absolute",
        width: "0",
        height: "0",
        pointerEvents: "none",
      });
      key.append(marker);
      const points = local.map(([u, v]) => {
        marker.style.left = `${(u! - localOrigin[0]!) * unit}px`;
        marker.style.top = `${(v! - localOrigin[1]!) * unit}px`;
        const point = marker.getBoundingClientRect();
        return [point.x - x, point.y - y];
      });
      marker.remove();
      return points;
    },
    { id, local, localOrigin, localWidth },
  );
  expect(points).toHaveLength(expected.length);
  for (const [index, [x, y]] of points.entries()) {
    const [u, v] = expected[index]!;
    expect(
      Math.hypot(x! - u!, y! - v!),
      `${id} landmark ${index}`,
    ).toBeLessThanOrEqual(0.5);
  }
}

const pairedBounds = Object.values(paired.geometry.bounds);
const pairedSize = paired.viewport.hostCssPx;
// x = 0.5 + cos(15°)(0.25+x) − sin(15°)(y−0.5); y is the other rotated component.
function enterWorld([x, y]: Point) {
  const c = Math.cos(Math.PI / 12);
  const s = Math.sin(Math.PI / 12);
  return [
    0.5 + (0.25 + x!) * c - (y! - 0.5) * s,
    0.5 + (0.25 + x!) * s + (y! - 0.5) * c,
  ];
}

test("HTML ISO Enter paints both notch edges for normal, selected and keyboard focus states", async ({
  page,
}) => {
  await open(page, "HtmlRenderer");
  await mount(page, pairedLayout, pairedMap);
  const root = page.locator(board);
  const enter = root.locator('[data-key-id="k2"]');
  const face = enter.locator(".keyviz-html-face");
  const ring = enter.locator("..").locator('[data-part="focus"]');
  const contour = paired.geometry.k2LocalContour;

  async function expectContour(layer: typeof face, color: string, size: Point) {
    const edges = layer.locator(".keyviz-html-polygon-edge");
    await expect(edges).toHaveCount(contour.length);
    const positions = await edges.evaluateAll((nodes) => {
      const root = nodes[0]!.closest('[aria-label^="Keyboard:"]')!;
      const { x, y } = root.getBoundingClientRect();
      return nodes.map((edge) => {
        const style = getComputedStyle(edge);
        const radius = parseFloat(style.height) / 2;
        const marker = document.createElement("span");
        Object.assign(marker.style, {
          position: "absolute",
          width: "0",
          height: "0",
          top: `${radius}px`,
        });
        edge.append(marker);
        // Measure the centers of the rounded ends after the board/key transforms.
        const ends = [radius, parseFloat(style.width) - radius].map((u) => {
          marker.style.left = `${u}px`;
          const { x: screenX, y: screenY } = marker.getBoundingClientRect();
          return [screenX - x, screenY - y] as const;
        });
        marker.remove();
        return {
          ends,
          color: style.backgroundColor,
          visible: radius > 0 && style.visibility === "visible",
          pointerEvents: style.pointerEvents,
        };
      });
    });
    const expected = contour.map((point) =>
      project(pairedBounds, size, enterWorld(point)),
    );
    for (const [i, edge] of positions.entries()) {
      expect(edge.color).toBe(color);
      expect(edge.visible).toBe(true);
      expect(edge.pointerEvents).toBe("none");
      for (const [endpoint, [x, y]] of edge.ends.entries()) {
        const [u, v] = expected[(i + endpoint) % expected.length]!;
        expect(
          Math.hypot(x - u, y - v),
          `edge ${i} end ${endpoint}`,
        ).toBeLessThanOrEqual(0.5);
      }
    }
  }

  await expectContour(face, "rgb(83, 98, 118)", pairedSize);
  await expect(face).toHaveCSS("box-shadow", "none");
  await expect(ring).toHaveCSS("visibility", "hidden");
  await page.evaluate(() =>
    (window as unknown as EventWindow).update({ type: "select", ids: ["k2"] }),
  );
  await expectContour(face, "rgb(146, 45, 0)", pairedSize);
  await expect(ring).toHaveCSS("visibility", "hidden");

  await page.locator("#before").focus();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(enter).toBeFocused();
  await expect(ring).toHaveCSS("visibility", "visible");
  await expect(ring).toHaveCSS("outline-style", "none");
  await expectContour(ring, "rgb(18, 67, 173)", pairedSize);
  const phoneSize = [325, 240];
  await page.locator(host).evaluate((node) => {
    Object.assign(node.style, { width: "325px", height: "240px" });
  });
  await settleResize(page);
  await expect(enter).toBeFocused();
  await expectContour(face, "rgb(146, 45, 0)", phoneSize);
  await expectContour(ring, "rgb(18, 67, 173)", phoneSize);
  await worldPicks(page, pairedBounds, phoneSize, [
    { world: enterWorld([0.49, 1.5]), id: null },
    { world: enterWorld([0.25, 1.01]), id: null },
    { world: enterWorld([0.51, 1.5]), id: "k2" },
    { world: enterWorld([0.25, 0.99]), id: "k2" },
  ]);
  await page.locator("#after").focus();
  await expect(ring).toHaveCSS("visibility", "hidden");
});

for (const backend of backends)
  test.describe(backend, () => {
    test("F28–F29 mounts a local camera and rejects invalid updates without hiding or moving a focused key", async ({
      page,
    }) => {
      await open(page, backend);
      await mount(page, pairedLayout, pairedMap);
      const root = page.locator(board);
      const left = root.locator('[data-key-id="space-left"]');
      const right = root.locator('[data-key-id="space-right"]');
      const fixture = paired.viewport;
      await page.evaluate(() =>
        (window as unknown as EventWindow).update({
          type: "setChoice",
          option: "spacebar",
          choice: "split",
        }),
      );
      await right.focus();
      const rollback = await page.evaluate((crop) => {
        const { renderer } = window as unknown as EventWindow;
        const original = renderer.getViewport();
        const codes = [
          () => renderer.setZoom(0),
          () => renderer.setZoom(Number.MIN_VALUE),
          () => renderer.panBy(Infinity, 0),
          () => renderer.fitKeys([]),
          () => renderer.fitKeys(["space-right"], { padding: -1 }),
          () => renderer.setVisibleKeys(["space"]),
          () => renderer.cropTo({ ...crop, minX: crop.maxX }),
        ].map((change) => {
          try {
            change();
          } catch (error) {
            return (error as { code: string }).code;
          }
        });
        return { codes, same: renderer.getViewport() === original };
      }, fixture.crop);
      expect(rollback).toEqual({
        codes: Array(7).fill("INVALID_VIEWPORT"),
        same: true,
      });
      await expect(right).toBeFocused();
      await landmarks(page, "space-right", [[0, 0.5]], [fixture.anchorCssPx]);
      await page.evaluate(
        ({ zoom, anchorCssPx: [x, y] }) =>
          (window as unknown as EventWindow).renderer.setZoom(zoom, {
            x: x!,
            y: y!,
          }),
        fixture,
      );
      await landmarks(
        page,
        "space-right",
        [
          [0, 0.5],
          [1, 0.5],
        ],
        [fixture.anchorCssPx, [315, 315]],
      );
      await expect(right).toBeFocused();
      await page.evaluate(
        ([dx, dy]) =>
          (window as unknown as EventWindow).renderer.panBy(dx!, dy!),
        fixture.panByCssPx,
      );
      await landmarks(
        page,
        "space-right",
        [
          [0, 0.5],
          [1, 0.5],
        ],
        [fixture.pickCssPx, [325, 310]],
      );
      await pickCss(page, fixture.pickCssPx, fixture.pick, fixture.worldPoint);
      await right.evaluate((node) => node.setAttribute("data-retained", "yes"));
      await page.keyboard.down("Space");
      await page.evaluate(
        (ids) =>
          (window as unknown as EventWindow).renderer.setVisibleKeys(ids),
        fixture.isolated,
      );
      await expect(left).toBeFocused();
      await expect(right).toBeHidden();
      await expect(root.getByRole("button")).toHaveCount(1);
      await page.keyboard.up("Space");
      await right.dispatchEvent("click");
      expect(
        (await events(page, "activate")).map(({ elementId }) => elementId),
      ).toEqual(["space-right"]);
      expect((await events(page, "release")).at(-1)).toMatchObject({
        elementId: "space-right",
        input: "keyboard",
      });
      await page.keyboard.press("Tab");
      await expect(page.locator("#after")).toBeFocused();
      await pickCss(
        page,
        fixture.pickCssPx,
        fixture.isolatedPick,
        fixture.worldPoint,
      );

      const frame = await page.evaluate(() => {
        const { renderer } = window as unknown as EventWindow;
        renderer.setVisibleKeys(null);
        renderer.fitKeys(["space-left", "space-right"], { padding: 0 });
        return renderer.getViewport();
      });
      expect(frame).toEqual({
        frame: fixture.crop,
        zoom: 1,
        pan: { x: 0, y: 0 },
      });
      await expect(right).toHaveAttribute("data-retained", "yes");
      await pickCss(page, [525, 2], "k2");
      await page.evaluate(
        (crop) => (window as unknown as EventWindow).renderer.cropTo(crop),
        fixture.crop,
      );
      await pickCss(page, [525, 2], null);
      await expect(root.getByRole("button")).toHaveCount(2);
      await page.evaluate(() =>
        (window as unknown as EventWindow).renderer.setVisibleKeys([]),
      );
      await expect(root.getByRole("button")).toHaveCount(0);
      await expect(root).toBeFocused();
      await pickCss(page, [265, 190], null);
    });

    test.describe("F28 DPR 2", () => {
      test.use({ deviceScaleFactor: 2 });
      test("clips partial paint, legends and native hits and retains the camera through resize and suspension", async ({
        page,
      }) => {
        await open(page, backend);
        await mount(page, pairedLayout, pairedMap);
        const root = page.locator(board);
        const space = root.locator('[data-key-id="space-right"]');
        await page.evaluate(() => {
          const { update, renderer } = window as unknown as EventWindow;
          update({ type: "setChoice", option: "spacebar", choice: "split" });
          renderer.fitKeys(["space-left", "space-right"], { padding: 0 });
        });
        const sample = async () => {
          const screenshot = (await root.screenshot({ scale: "css" })).toString(
            "base64",
          );
          return page.evaluate(async (image) => {
            const png = new Image();
            png.src = `data:image/png;base64,${image}`;
            await png.decode();
            const canvas = document.createElement("canvas");
            canvas.width = png.width;
            canvas.height = png.height;
            const context = canvas.getContext("2d")!;
            context.drawImage(png, 0, 0);
            // Same independent world projection for fit and the thin crop, at scale 265.
            const pixels = context.getImageData(330, 168, 140, 44).data;
            const bands = { outside: 0, center: 0 };
            for (let i = 0; i < pixels.length; i += 4) {
              if (
                pixels[i]! < 96 &&
                pixels[i + 1]! < 96 &&
                pixels[i + 2]! < 96
              ) {
                const y = 168 + Math.floor(i / 4 / 140);
                bands[y >= 187 && y <= 192 ? "center" : "outside"]++;
              }
            }
            return {
              bands,
              face: Array.from(context.getImageData(340, 150, 1, 1).data),
            };
          }, screenshot);
        };
        const fitted = await sample();
        expect(fitted.bands.outside).toBeGreaterThan(0);
        expect(fitted.face).toEqual([255, 255, 255, 255]);
        await space.focus();
        await page.evaluate(() =>
          (window as unknown as EventWindow).renderer.cropTo({
            minX: -0.5,
            minY: 2.99,
            maxX: 1.5,
            maxY: 3.01,
          }),
        );
        const clipped = await sample();
        expect(clipped.bands.outside).toBe(0);
        expect(clipped.bands.center).toBeGreaterThan(0); // text survives inside the clip
        expect(clipped.face).toEqual([245, 246, 248, 255]);
        await expect(space).toBeFocused();
        const native = await root.evaluate((node) => {
          const { x, y } = node.getBoundingClientRect();
          return [150, 190].map(
            (dy) =>
              document
                .elementFromPoint(x + 390, y + dy)
                ?.closest("[data-key-id]")
                ?.getAttribute("data-key-id") ?? null,
          );
        });
        expect(native).toEqual([null, "space-right"]);
        await pickCss(page, [390, 150], null);
        await pickCss(page, [397.5, 190], "space-right", [1, 3]);
        await page.keyboard.press("Space"); // partial visibility still accepts keyboard input
        expect((await events(page, "activate")).at(-1)).toMatchObject({
          elementId: "space-right",
          input: "keyboard",
        });

        const camera = await page.evaluate(() =>
          (window as unknown as EventWindow).renderer.getViewport(),
        );
        await page.locator(host).evaluate((node) => {
          node.style.height = "0";
        });
        await expect(space).toBeHidden();
        const suspended = await page.evaluate(() => {
          const { renderer } = window as unknown as EventWindow;
          let code;
          try {
            renderer.setZoom(2, { x: 0, y: 0 });
          } catch (error) {
            code = (error as { code: string }).code;
          }
          return {
            viewport: renderer.getViewport(),
            code,
            dpr: devicePixelRatio,
          };
        });
        expect(suspended).toEqual({
          viewport: camera,
          code: "INVALID_VIEWPORT",
          dpr: 2,
        });
        await page
          .locator(host)
          .evaluate((node) =>
            Object.assign(node.style, { width: "265px", height: "190px" }),
          );
        await expect(space).toBeVisible();
        // Use an integral CSS probe: native events in some engines round clientX.
        await pickCss(page, [199, 95], "space-right", [
          (199 - 66.25) / 132.5,
          3,
        ]);
        const origin = await screenOrigin(page);
        const previousActivations = (await events(page, "activate")).length;
        await page.mouse.move(origin.x + 199, origin.y + 95);
        await page.mouse.down();
        const press = (await events(page, "press")).at(-1)!;
        expect(press).toMatchObject({
          elementId: "space-right",
          input: "pointer",
        });
        expect(
          await root.evaluate(
            (node, id) => node.hasPointerCapture(id),
            press.pointerId!,
          ),
        ).toBe(true);
        await page.evaluate(() =>
          (window as unknown as EventWindow).renderer.panBy(0, -200),
        );
        await expect(space).toBeHidden();
        expect(
          await root.evaluate(
            (node, id) => node.hasPointerCapture(id),
            press.pointerId!,
          ),
        ).toBe(false);
        expect((await events(page, "release")).at(-1)).toEqual({
          ...press,
          type: "release",
        });
        await page.mouse.up();
        expect(await events(page, "activate")).toHaveLength(
          previousActivations,
        );
        await page.evaluate(() =>
          (window as unknown as EventWindow).renderer.resetViewport(),
        );
        await landmarks(page, "space-right", [[0, 0.5]], [[57.5, 157.5]]);
        await expect(root.getByRole("button")).toHaveCount(5);
        await page.evaluate(() =>
          (window as unknown as EventWindow).renderer.dispose(),
        );
        const after = await page.evaluate(() => {
          const w = window as unknown as EventWindow;
          let code;
          try {
            w.renderer.resetViewport();
          } catch (error) {
            code = (error as { code: string }).code;
          }
          w.mountAgain();
          return { code, viewport: w.renderer.getViewport() };
        });
        expect(after).toEqual({
          code: "INVALID_LIFECYCLE",
          viewport: { zoom: 1, pan: { x: 0, y: 0 } },
        });
      });
    });

    test("F29 isolation resolves overlapping hits and rejects a tangent circle or concave notch", async ({
      page,
    }) => {
      await open(page, backend);
      await mount(page, overlap, undefined, [660, 410]);
      const root = page.locator(board);
      const point = project(
        padded(matrix.f17.contentBounds),
        [660, 410],
        [1.25, 0.75],
      );
      await pickCss(page, point, "knob");
      await page.evaluate(() =>
        (window as unknown as EventWindow).renderer.setVisibleKeys(["key"]),
      );
      await expect(root.getByRole("button")).toHaveCount(1);
      await expect(root.locator('[data-key-id="decal"]')).toBeHidden();
      await pickCss(page, point, "key");
      await page.evaluate(() => {
        const { renderer } = window as unknown as EventWindow;
        renderer.setVisibleKeys(null);
        renderer.cropTo({ minX: 1.75, minY: 0.6, maxX: 1.95, maxY: 0.9 });
      });
      await expect(root.getByRole("button")).toHaveCount(1);
      await expect(root.locator('[data-key-id="knob"]')).toBeHidden();
      await pickCss(page, [330, 205], "key");
      await mount(page, iso);
      await page.evaluate(() =>
        (window as unknown as EventWindow).renderer.cropTo({
          minX: 0.1,
          minY: 1.25,
          maxX: 0.5,
          maxY: 1.75,
        }),
      );
      await expect(root.getByRole("button")).toHaveCount(0);
      await pickCss(page, [265, 190], null);
    });

    test("draws the paired authored contour and projects it through resize", async ({
      page,
    }) => {
      await open(page, backend);
      await mount(page, pairedLayout, pairedMap);
      const root = page.locator(board);
      const enter = root.locator('[data-key-id="k2"]');
      const outline = paired.geometry.k2LocalContour;
      if (backend === "SvgRenderer") {
        const viewBox = await root.evaluate((node: SVGSVGElement) => {
          const { x, y, width, height } = node.viewBox.baseVal;
          return [x, y, width, height];
        });
        for (const [index, value] of [-0.65, -0.15, 5.3, 3.8].entries())
          expect(viewBox[index]).toBeCloseTo(value, 6);
        const vertices = await enter
          .locator('[data-part="hit"]')
          .evaluate((node) =>
            [
              ...node.getAttribute("d")!.matchAll(/(-?[\d.]+)[ ,]+(-?[\d.]+)/g),
            ].map(([, x, y]) => [Number(x), Number(y)]),
          );
        expect(vertices).toEqual(outline);
        const box = await enter
          .locator("clipPath rect")
          .first()
          .evaluate((node) =>
            ["x", "y", "width", "height"].map((name) =>
              Number(node.getAttribute(name)),
            ),
          );
        for (const [i, value] of Object.values(paired.scene.k2Box).entries())
          expect(box[i]).toBeCloseTo(value, 8);
      } else {
        await expect(enter).toHaveAttribute("type", "button");
        await expect(root.locator("svg, canvas")).toHaveCount(0);
        const vertices = await enter.evaluate((node) =>
          [
            ...getComputedStyle(node).clipPath.matchAll(/([\d.]+)% ([\d.]+)%/g),
          ].map(([, x, y]) => [(Number(x) * 1.5) / 100, (Number(y) * 2) / 100]),
        );
        expect(vertices).toHaveLength(outline.length);
        for (const [i, [x, y]] of vertices.entries()) {
          expect(x).toBeCloseTo(outline[i]![0]!, 5);
          expect(y).toBeCloseTo(outline[i]![1]!, 5);
        }
      }
      const probes = [
        { world: enterWorld([0.25, 0.5]), id: "k2" },
        { world: enterWorld([0.25, 1.5]), id: null },
        { world: enterWorld([0.49, 1.5]), id: null },
        { world: enterWorld([0.51, 1.5]), id: "k2" },
        { world: [4, 0.5], id: "encoder-0" },
        { world: [3.51, 0.01], id: null },
        { world: [-0.49, 0.02], id: "k1" }, // physical margin, outside the inset face
        { world: [-0.52, 0.02], id: null },
      ];
      for (const size of [pairedSize, [325, 240], [720, 240]]) {
        await page.locator(host).evaluate(
          (node, [width, height]) =>
            Object.assign(node.style, {
              width: `${width}px`,
              height: `${height}px`,
            }),
          size,
        );
        await settleResize(page);
        await landmarks(
          page,
          "k2",
          outline,
          outline.map((local) =>
            project(pairedBounds, size, enterWorld(local)),
          ),
          1.5,
        );
        await landmarks(
          page,
          "encoder-0",
          [
            [0.5, 0.5],
            [1, 0.5],
          ],
          [
            [4, 0.5],
            [4.5, 0.5],
          ].map((world) => project(pairedBounds, size, world)),
        );
        await worldPicks(page, pairedBounds, size, probes);
        const scale =
          project(pairedBounds, size, [1, 0])[0] -
          project(pairedBounds, size, [0, 0])[0];
        const edgeProbes = [
          ...probes,
          ...[-1, 1].flatMap((side) => {
            const delta = (side * 0.45) / scale;
            const diagonal = (0.5 + delta) * Math.SQRT1_2;
            return [
              {
                world: enterWorld([0.5 + delta, 1.5]),
                id: side > 0 ? "k2" : null,
              },
              {
                world: [4 + diagonal, 0.5 + diagonal],
                id: side < 0 ? "encoder-0" : null,
              },
            ];
          }),
        ];
        const nativeHits = await root.evaluate(
          (node, points) => {
            const { x, y } = node.getBoundingClientRect();
            return points.map(
              ([u, v]) =>
                node.ownerDocument
                  .elementFromPoint(x + u!, y + v!)
                  ?.closest("[data-key-id]")
                  ?.getAttribute("data-key-id") ?? null,
            );
          },
          edgeProbes.map(({ world }) => project(pairedBounds, size, world)),
        );
        expect(nativeHits).toEqual(edgeProbes.map(({ id }) => id));
      }
      await pickCss(page, [38, 120], null);
      await pickCss(page, [682, 120], null);
      const event = (await events(page, "activate")).find(
        ({ elementId }) => elementId === "encoder-0",
      );
      expect(event).toMatchObject({
        layout: "demo",
        encoder: { kind: "encoder", index: 0 },
      });
      expect(event).not.toHaveProperty("address");
      expect(event?.boardPoint?.x).toBeCloseTo(4, 8);
      expect(event?.boardPoint?.y).toBeCloseTo(0.5, 8);
      await page.evaluate(() =>
        (window as unknown as EventWindow).update({
          type: "setChoice",
          option: "spacebar",
          choice: "split",
        }),
      );
      await worldPicks(
        page,
        pairedBounds,
        [720, 240],
        paired.geometry.picks
          .map(({ point, split }) => ({ world: point, id: split }))
          .filter(({ world }) => world[0] !== 0.5),
      );
      await page
        .locator(host)
        .evaluate((node) =>
          Object.assign(node.style, { width: "530px", height: "380px" }),
        );
      await settleResize(page);
      await pickCss(page, [115, 315], "space-right", [0.5, 3]);
    });

    test("P4.4 native F04 keeps the full stepped hit target and an inert decal", async ({
      page,
    }) => {
      await open(page, backend);
      await mount(page, stepped);
      const root = page.locator(board);
      await expect(root.getByRole("button")).toHaveCount(3);
      const decal = root.locator('[data-key-id="decal"]');
      await expect(decal).toHaveAttribute("aria-hidden", "true");
      await expect(decal).not.toHaveAttribute("tabindex");
      const bounds = padded([0, 0, 4.75, 1]);
      await worldPicks(page, bounds, pairedSize, matrix.f04.picks);
      const width = matrix.f04.entries[0]!.physicalWidth;
      await landmarks(
        page,
        "caps",
        [
          [0, 0],
          [width, 1],
        ],
        [
          [0, 0],
          [width, 1],
        ].map((point) => project(bounds, pairedSize, point)),
        width,
      );
    });

    test("P4.4 native F03/F06/F07 match isolated concavity and off-center rotations", async ({
      page,
    }) => {
      await open(page, backend);
      await mount(page, iso);
      await worldPicks(
        page,
        padded(matrix.f03.contentBounds),
        pairedSize,
        matrix.f03.picks,
      );
      await landmarks(
        page,
        "enter",
        matrix.f03.localContour,
        matrix.f03.localContour.map(([x, y]) =>
          project(padded(matrix.f03.contentBounds), pairedSize, [x! + 0.5, y!]),
        ),
        1.5,
        [-0.5, 0],
      );
      await mount(page, pivot);
      const pivotBounds = padded(matrix.f07.contentBounds);
      const thumb = [
        [0, 0],
        [2, 0],
        [2, 1.5],
        [0, 1.5],
      ];
      // F07: 30° around (−3,−1.5), with the local origin half a unit right and one unit down.
      await landmarks(
        page,
        "thumb",
        thumb,
        thumb.map(([u, v]) => {
          const x = u! + 0.5;
          const y = v! + 1;
          return project(pivotBounds, pairedSize, [
            -3 + (Math.sqrt(3) / 2) * x - 0.5 * y,
            -1.5 + 0.5 * x + (Math.sqrt(3) / 2) * y,
          ]);
        }),
        2,
      );
      await worldPicks(page, pivotBounds, pairedSize, matrix.f07.picks);
      await mount(page, split);
      const bounds = padded(matrix.f06.contentBounds);
      const first = matrix.f06.entries[0]!;
      await landmarks(
        page,
        first.id,
        [
          [0, 0],
          [1, 0],
          [1, 1],
        ],
        [
          [-2.25, -1.5],
          [-2.25, -0.5],
          [-3.25, -0.5],
        ].map((world) => project(bounds, pairedSize, world)),
      );
      await worldPicks(page, bounds, pairedSize, [
        ...matrix.f06.entries.map(({ id, center }) => ({ world: center, id })),
        matrix.f06.gapPick,
      ]);
    });

    test("matches overlap and empty scenes", async ({ page }) => {
      await open(page, backend);
      await mount(page, overlap, undefined, [660, 410]);
      await landmarks(
        page,
        "knob",
        [
          [0, 0],
          [-0.5, 0],
          [0.5, 0],
          [0, -0.5],
          [0, 0.5],
        ],
        [
          [1.25, 0.75],
          [0.75, 0.75],
          [1.75, 0.75],
          [1.25, 0.25],
          [1.25, 1.25],
        ].map((point) =>
          project(padded(matrix.f17.contentBounds), [660, 410], point),
        ),
        1,
        [-0.5, -0.5],
      );
      await worldPicks(
        page,
        padded(matrix.f17.contentBounds),
        [660, 410],
        matrix.f17.picks,
      );
      const f17 = page.locator(board);
      await expect(f17.locator("[data-key-id]")).toHaveCount(5);
      await expect(f17.getByRole("button")).toHaveCount(3);
      for (const id of ["decal", "blocker"]) {
        const inert = f17.locator(`[data-key-id="${id}"]`);
        await expect(inert).toHaveAttribute("aria-hidden", "true");
        await expect(inert).not.toHaveAttribute("tabindex", /.+/);
      }
      const viewportSize = [360, 160];
      await mount(page, viewport, undefined, viewportSize);
      for (const fixture of matrix.f15.views) {
        await page.evaluate(
          (layout) =>
            (window as unknown as EventWindow).update({
              type: "setLayout",
              layout,
            }),
          fixture.layout,
        );
        await expect(page.locator(board).getByRole("button")).toHaveCount(
          fixture.ids.length,
        );
        await pickCss(
          page,
          project(fixture.bounds, viewportSize, fixture.pick).map(Math.round),
          fixture.id,
        );
        if (fixture.paddedOnly)
          await pickCss(
            page,
            project(fixture.bounds, viewportSize, fixture.paddedOnly),
            null,
          );
      }
    });

    test("draws and picks all F20–F27 fixture layouts", async ({ page }) => {
      await open(page, backend);
      const size = [800, 664];
      const fixtures: readonly [
        LayoutDocument,
        KeymapDocument | undefined,
        {
          count: number;
          contentBounds: Point;
          picks: readonly { world: Point; id: string | null }[];
        },
      ][] = [
        [desktop("ansi"), undefined, matrix.f20.ansi],
        [desktop("iso"), undefined, matrix.f20.iso],
        [desktop("tkl"), undefined, matrix.f21],
        [alice().layout, alice().keymap, matrix.f22],
        [forty().layout, forty().keymap, matrix.f23],
        [jis().layout, jis().keymap, matrix.f24],
        [encoders().layout, encoders().keymap, matrix.f25],
        [desktop("southpaw"), undefined, matrix.f26],
        [portrait(), undefined, matrix.f27],
      ];
      for (const [layout, map, fixture] of fixtures) {
        await test.step(layout.id, async () => {
          await mount(page, layout, map, size);
          const root = page.locator(board);
          await expect(root.getByRole("button")).toHaveCount(fixture.count);
          const bounds = padded(fixture.contentBounds);
          await worldPicks(page, bounds, size, fixture.picks);
          if (fixture === matrix.f22) {
            for (const { world, id } of matrix.f22.picks.slice(0, 2)) {
              await landmarks(
                page,
                id!,
                [[0.5, 0.5]],
                [project(bounds, size, world)],
              );
            }
          }
          if (fixture === matrix.f27) {
            await landmarks(page, "r1c1", [[0.5, 0.5]], [[360, 52]]);
            await landmarks(page, "r8c2", [[0.5, 0.5]], [[440, 612]]);
            for (const { point, id } of matrix.f27.picksCssPx)
              await pickCss(page, point, id);
          }
        });
      }
    });

    test("keeps keys and focus while updating and handles once-only activation and teardown", async ({
      page,
    }) => {
      await open(page, backend);
      await mount(page, pairedLayout, pairedMap);
      const key = page.locator(board).locator('[data-key-id="k1"]');
      const space = page.locator(board).locator('[data-key-id="space"]');
      const knob = page.locator(board).locator('[data-key-id="encoder-0"]');
      await expect(key).toHaveAccessibleName("Q, Ctrl");
      await page.locator("#before").focus();
      await page.keyboard.press("Tab");
      await expect(key).toBeFocused();
      const ring = (
        backend === "SvgRenderer" ? key : key.locator("..")
      ).locator('[data-part="focus"]');
      await expect(ring).toHaveCSS("visibility", "visible");
      if (backend === "SvgRenderer")
        await expect(key.locator('[data-part="focus"]')).toHaveCSS(
          "stroke-width",
          "2px",
        );
      await key.evaluate((node) =>
        node.setAttribute("data-test-retained", "yes"),
      );
      await page.keyboard.press("Shift+Enter");
      await page.keyboard.press("Alt+Space");
      expect(await events(page, "activate")).toHaveLength(0);
      await page.keyboard.down("Enter");
      await page.keyboard.down("Enter"); // repeat
      await page.keyboard.up("Enter");
      await page.keyboard.down("Space");
      expect(await events(page, "activate")).toHaveLength(1);
      await page.keyboard.down("Space");
      await page.keyboard.up("Space");
      expect(
        (await events(page))
          .filter(
            ({ input, type }) =>
              input === "keyboard" &&
              ["press", "activate", "release"].includes(type),
          )
          .map(({ type, key }) => [type, key]),
      ).toEqual([
        ["press", "Enter"],
        ["activate", undefined],
        ["release", "Enter"],
        ["press", " "],
        ["release", " "],
        ["activate", undefined],
      ]);
      await page.evaluate(() =>
        (window as unknown as EventWindow).update({
          type: "setLayer",
          layer: "nav",
        }),
      );
      await expect(key).toHaveAccessibleName("Home");
      await page.evaluate(() =>
        (window as unknown as EventWindow).update({
          type: "select",
          ids: ["k1"],
        }),
      );
      await expect(key).toHaveAttribute("aria-pressed", "true");
      await expect(ring).toHaveCSS("visibility", "visible");
      if (backend === "HtmlRenderer") {
        await expect(key.locator(".keyviz-html-face")).toHaveCSS(
          "box-shadow",
          /rgb\(146, 45, 0\)/,
        );
        await expect(ring).toHaveCSS("outline-color", "rgb(18, 67, 173)");
      }
      await expect(key).toHaveAttribute("data-test-retained", "yes");
      await expect(key).toBeFocused();

      const beforeBlur = (await events(page, "release")).length;
      await page.keyboard.down("Space");
      await space.focus();
      await expect(space).toBeFocused();
      expect((await events(page, "release")).slice(beforeBlur)).toMatchObject([
        { elementId: "k1", input: "keyboard", key: " " },
      ]);
      await page.keyboard.up("Space");
      expect(await events(page, "release")).toHaveLength(beforeBlur + 1);
      expect(await events(page, "activate")).toHaveLength(2);

      await page.keyboard.down("Space");
      await page.evaluate(() =>
        (window as unknown as EventWindow).update({
          type: "setChoice",
          option: "spacebar",
          choice: "split",
        }),
      );
      await expect(knob).toBeFocused();
      await expect(ring).toHaveCSS("visibility", "hidden");
      await page.keyboard.up("Space");
      expect(await events(page, "activate")).toHaveLength(2);
      expect((await events(page, "release")).at(-1)).toMatchObject({
        elementId: "space",
        key: " ",
      });

      await page.evaluate(() =>
        (window as unknown as EventWindow).reverseOrder(),
      );
      await expect(
        page.locator(board).locator("[data-key-id]").first(),
      ).toHaveAttribute("data-key-id", "encoder-0");
      await expect(knob).toBeFocused();

      // A mount error must leave the existing view usable; zero-size suspends input.
      const duplicate = await page.evaluate(() => {
        try {
          (window as unknown as EventWindow).mountAgain();
        } catch (error) {
          return (error as { code: string }).code;
        }
      });
      expect(duplicate).toBe("INVALID_LIFECYCLE");
      await page.locator(host).evaluate((node) => {
        node.style.height = "0";
      });
      await expect(key).toHaveAttribute("tabindex", "-1");
      await key.focus();
      await page.keyboard.press("Enter");
      expect(await events(page, "activate")).toHaveLength(2);
      await page.locator(host).evaluate((node) => {
        node.style.height = "380px";
      });
      await expect(key).toHaveAttribute("tabindex", "0");
      await pickCss(page, [465, 65], "encoder-0");
      await knob.dispatchEvent("click");
      expect((await events(page, "activate")).at(-1)).toMatchObject({
        elementId: "encoder-0",
        input: "programmatic",
      });
      const lifecycle = await page.evaluate(() => {
        const w = window as unknown as EventWindow;
        const container = document.querySelector("#host")!;
        const old = container.querySelector("[aria-label]")!;
        const oldKey = old.querySelector('[data-key-id="k1"]')!;
        const sibling = document.createElement("i");
        container.prepend(sibling);
        w.renderer.dispose();
        w.renderer.dispose();
        const count = w.events.length;
        oldKey.dispatchEvent(new MouseEvent("click", { bubbles: true }));
        let code;
        try {
          w.update({ type: "setLayer", layer: "base" });
        } catch (error) {
          code = (error as { code: string }).code;
        }
        w.mountAgain();
        return {
          code,
          retained: sibling.parentNode === container,
          stale: w.events.length - count,
          attached: old.isConnected,
        };
      });
      expect(lifecycle).toEqual({
        code: "INVALID_LIFECYCLE",
        retained: true,
        stale: 0,
        attached: false,
      });
      await pickCss(page, [465, 65], "encoder-0");
    });

    test("keeps both touch presses when the second key takes focus", async ({
      page,
    }) => {
      await open(page, backend);
      await mount(page, pairedLayout, pairedMap);
      const root = page.locator(board);
      const origin = await screenOrigin(page);
      const touches = [
        [0, 0.5],
        [4, 0.5],
      ].map((point, id) => {
        const [x, y] = project(pairedBounds, pairedSize, point);
        return { id, x: origin.x + x, y: origin.y + y };
      });
      const session = await page.context().newCDPSession(page);
      await session.send("Emulation.setTouchEmulationEnabled", {
        enabled: true,
        maxTouchPoints: 2,
      });
      await session.send("Input.dispatchTouchEvent", {
        type: "touchStart",
        touchPoints: touches,
      });

      await expect(root.locator('[data-key-id="encoder-0"]')).toBeFocused();
      expect(await events(page, "blur")).toMatchObject([
        { elementId: "k1", input: "pointer" },
      ]);
      const presses = await events(page, "press");
      expect(presses).toMatchObject([
        { elementId: "k1", input: "pointer", pointerId: expect.any(Number) },
        {
          elementId: "encoder-0",
          input: "pointer",
          pointerId: expect.any(Number),
        },
      ]);
      const pointerIds = presses.map(({ pointerId }) => pointerId!);
      expect(new Set(pointerIds).size).toBe(2);
      expect(await events(page, "release")).toEqual([]);
      expect(await events(page, "activate")).toEqual([]);
      expect(
        await root.evaluate(
          (node: SVGSVGElement, ids) =>
            ids.every((id) => node.hasPointerCapture(id)),
          pointerIds,
        ),
      ).toBe(true);

      await session.send("Input.dispatchTouchEvent", {
        type: "touchEnd",
        touchPoints: [],
      });
      const owners = (events: KeyEvent[]) =>
        events.map(({ elementId, input, pointerId }) => ({
          elementId,
          input,
          pointerId,
        }));
      const releases = await events(page, "release");
      expect(releases).toHaveLength(2);
      expect(owners(releases)).toEqual(expect.arrayContaining(owners(presses)));
      expect(
        (await events(page, "activate"))
          .map(({ elementId }) => elementId)
          .sort(),
      ).toEqual(["encoder-0", "k1"]);
    });

    test("balances pointer cancellation, off-key release and disposal without activation", async ({
      page,
    }) => {
      await open(page, backend);
      const fixture = encoders();
      await mount(page, fixture.layout, fixture.keymap);
      const bounds = padded(matrix.f25.contentBounds);
      const origin = await screenOrigin(page);
      const [x, y] = project(bounds, pairedSize, [0.5, 0.5]);
      await page.mouse.move(origin.x + x, origin.y + y);
      await page.mouse.down();
      const first = (await events(page, "press"))[0]!;
      expect(first).toMatchObject({
        elementId: "encoder-volume",
        input: "pointer",
        layout: "main",
        address: { kind: "matrix", row: 0, col: 0 },
        encoder: { kind: "encoder", index: 0 },
        pointerId: expect.any(Number),
      });
      await page
        .locator(board)
        .dispatchEvent("pointercancel", { pointerId: first.pointerId });
      await page.mouse.up();
      expect(await events(page, "activate")).toEqual([]);
      expect(await events(page, "release")).toEqual([
        { ...first, type: "release" },
      ]);

      await page.mouse.down();
      await page.mouse.move(origin.x + x, origin.y - 2);
      await page.mouse.up();
      expect(await events(page, "activate")).toEqual([]);
      expect(await events(page, "release")).toHaveLength(2);
      expect(
        (await events(page, "leave")).map(({ elementId }) => elementId),
      ).toContain("encoder-volume");

      await page.mouse.move(origin.x + x, origin.y + y);
      await page.mouse.down();
      await page.evaluate(() =>
        (window as unknown as EventWindow).renderer.dispose(),
      );
      await page.mouse.up();
      expect(await events(page, "activate")).toEqual([]);
      expect(await events(page, "release")).toHaveLength(3);
      await expect(page.locator(board)).toHaveCount(0);
    });

    test("keeps hostile text literal and clip references local across mounts", async ({
      page,
    }) => {
      await open(page, backend);
      const input = structuredClone(literal);
      const hostile =
        '</text><image href="/unexpected" onload="alert(1)"> & ⌨️';
      input.layouts[0]!.elements[0]!.legends[0]!.text = hostile;
      const requests: string[] = [];
      page.on("request", (request) =>
        requests.push(new URL(request.url()).pathname),
      );
      await mount(page, input);
      const outcome = await page.evaluate(async (backend) => {
        const entry =
          backend === "SvgRenderer"
            ? "keyviz/renderers/svg"
            : "keyviz/renderers/html";
        const core = "keyviz/core";
        const Renderer = (await import(entry))[backend] as
          | typeof SvgRenderer
          | typeof HtmlRenderer;
        const { compileScene, createState } = (await import(
          core
        )) as typeof import("../../src/core/index.js");
        const layout = {
          schemaVersion: 1,
          id: "fixture",
          name: "Fixture",
          units: "u",
          defaultLayout: "fixture",
          layouts: [
            {
              id: "fixture",
              elements: [
                {
                  id: 'literal"#x',
                  kind: "key",
                  pose: { x: 0, y: 0 },
                  shape: { type: "rect", w: 1, h: 1 },
                  legends: [{ text: "Second view", anchor: "center" }],
                },
              ],
            },
          ],
        } as const;
        const second = new Renderer();
        const container = document.createElement("div");
        Object.assign(container.style, { width: "230px", height: "180px" });
        second.mount(container, compileScene(createState({ layout })), {
          interactive: false,
        });
        document.body.append(container);
        const roots = [
          ...document.querySelectorAll('[aria-label^="Keyboard:"]'),
        ];
        if (backend === "HtmlRenderer") {
          const legend = roots[0]!.querySelector('[data-part="legend"]')!;
          const face = legend.parentElement!;
          return {
            clipping: [
              getComputedStyle(face).overflow,
              getComputedStyle(legend).overflow,
            ],
          };
        }
        const ids = roots.flatMap((svg) =>
          [...svg.querySelectorAll("clipPath")].map((clip) => clip.id),
        );
        const references = roots.map((svg) =>
          [...svg.querySelectorAll("[clip-path]")].map((node) => {
            const id = node.getAttribute("clip-path")!.slice(5, -1);
            return document.getElementById(id)?.closest("svg") === svg;
          }),
        );
        return {
          ids,
          references,
          namespaced: roots.every((svg) =>
            [svg, ...svg.querySelectorAll("*")].every(
              ({ namespaceURI }) =>
                namespaceURI === "http://www.w3.org/2000/svg",
            ),
          ),
        };
      }, backend);
      if (outcome.ids) {
        expect(outcome.namespaced).toBe(true);
        expect(outcome.ids.length).toBeGreaterThanOrEqual(6);
        expect(new Set(outcome.ids).size).toBe(outcome.ids.length);
        for (const references of outcome.references) {
          expect(references.length).toBeGreaterThanOrEqual(2);
          expect(references.every(Boolean)).toBe(true);
        }
      } else {
        expect(outcome.clipping).toEqual(["hidden", "hidden"]);
      }
      const root = page.locator(board);
      await expect(
        root.locator(
          backend === "SvgRenderer" ? "text" : '[data-part="legend"]',
        ),
      ).toHaveText([hostile, "first line", "second line ⌨️"]);
      await expect(root.getByRole("button")).toHaveAccessibleName(
        `${hostile}, first line second line ⌨️`,
      );
      const staticView = page.getByRole("img", { name: "Keyboard: fixture" });
      await expect(staticView.getByRole("button")).toHaveCount(0);
      await expect(
        staticView.locator(
          backend === "SvgRenderer" ? "text" : '[data-part="legend"]',
        ),
      ).toHaveText("Second view");
      await expect(
        page.locator(
          '[aria-label^="Keyboard:"] :is(img,image,script,foreignObject,b)',
        ),
      ).toHaveCount(0);
      expect(requests).not.toContain("/unexpected");
    });
  });
