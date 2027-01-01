import { expect, test, type Page } from "@playwright/test";
import type { KeyEvent } from "../../src/renderers/svg.js";
import lily58 from "../fixtures/keyboards/lily58/qmk-keyboard.json" with { type: "json" };
import planck from "../fixtures/keyboards/planck-rev6/qmk-keyboard.json" with { type: "json" };
import { wt60NativeReference } from "../fixtures/keyboards/wt60-d/native-reference.js";
import wt60 from "../fixtures/keyboards/wt60-d/qmk-keyboard.json" with { type: "json" };
import synthetic from "../fixtures/synthetic/expectations.json" with { type: "json" };
import padNative from "../fixtures/synthetic/f01/macropad.native.json" with { type: "json" };
import padQmk from "../fixtures/synthetic/f01/macropad.qmk.json" with { type: "json" };

type Point = readonly [number, number];
type Bounds = readonly [number, number, number, number];
type Probe = readonly [Point, string | null];
type Key = { id: string; corners: readonly Point[]; label?: string };
type Backend = (typeof backends)[number];
type TestWindow = Window & {
  loadBoard: (data: unknown) => unknown;
  activations: { backend: Backend; event: KeyEvent }[];
};
const backends = ["svg", "html"] as const;
const origin = "http://127.0.0.1:4174";
const url = `${origin}/qmk-renderer-contract.html`;
const size = [
  [530, 180],
  [320, 230],
] as const;

async function open(page: Page) {
  const outsideRequests: string[] = [];
  await page.route(/.*/, async (route) => {
    if (new URL(route.request().url()).origin === origin)
      await route.continue();
    else {
      outsideRequests.push(route.request().url());
      await route.abort();
    }
  });
  await page.route(url, (route) =>
    route.fulfill({
      contentType: "text/html",
      body: `<!doctype html><title>QMK renderer contract</title>
        <link rel="stylesheet" href="/lib/html.css">
        <script type="importmap">{"imports":{
          "keyviz/adapters": "/lib/adapters.js", "keyviz/adapters/qmk": "/lib/qmk.js",
          "keyviz/core": "/lib/core.js", "keyviz/geometry": "/lib/geometry.js",
          "keyviz/renderers/svg": "/lib/svg.js", "keyviz/renderers/html": "/lib/html.js"
        }}</script>
        <div id="svg"></div><div id="html"></div>
        <script type="module">
          import { parseNative } from "keyviz/adapters";
          import { qmkAdapter } from "keyviz/adapters/qmk";
          import { createState, compileScene } from "keyviz/core";
          import { pickElement } from "keyviz/geometry";
          import { SvgRenderer } from "keyviz/renderers/svg";
          import { HtmlRenderer } from "keyviz/renderers/html";
          const renderers = { svg: new SvgRenderer(), html: new HtmlRenderer() };
          let mounted = false;
          window.activations = [];
          window.loadBoard = ({ input, format, name, probes }) => {
            const result = format === "qmk" ? qmkAdapter.parse(input, { defaultLayout: name }) : parseNative(input);
            if (!result.ok) return { diagnostics: result.diagnostics };
            const scene = compileScene(createState({ layout: result.value }));
            for (const [backend, renderer] of Object.entries(renderers)) {
              if (mounted) renderer.update(scene);
              else renderer.mount(document.getElementById(backend), scene, {
                interactive: true, onEvent: (event) => {
                  if (event.type === "activate") window.activations.push({ backend, event });
                },
              });
            }
            mounted = true;
            const { minX, minY, maxX, maxY } = scene.contentBounds;
            return {
              layout: scene.layout,
              bounds: [minX, minY, maxX, maxY],
              order: scene.elements.map(({ id }) => id),
              hits: probes.map(([x, y]) => pickElement(scene.elements, { x, y })?.id ?? null),
            };
          };
        </script>`,
    }),
  );
  await page.setViewportSize({ width: 800, height: 600 });
  expect((await page.goto(url))?.ok()).toBe(true);
  return outsideRequests;
}

function load(
  page: Page,
  input: unknown,
  format: "native" | "qmk",
  name?: string,
  probes: readonly Probe[] = [],
) {
  return page.evaluate(
    (data) => (window as unknown as TestWindow).loadBoard(data),
    { input, format, name, probes: probes.map(([world]) => world) },
  );
}

function rect(
  id: string,
  x: number,
  y: number,
  w = 1,
  h = 1,
  label?: string,
): Key {
  return {
    id,
    corners: [
      [x, y],
      [x + w, y],
      [x + w, y + h],
      [x, y + h],
    ],
    ...(label !== undefined && { label }),
  };
}

function matrixRects(
  source: readonly {
    x: number;
    y: number;
    w?: number;
    h?: number;
    matrix: readonly number[];
    label?: string;
  }[],
) {
  return source.map(({ x, y, w, h, matrix: [row, col], label }) =>
    rect(`m${row}-${col}`, x, y, w, h, label),
  );
}

// Fit the authored board extents and the default 0.15u padding without using a
// renderer's measured key positions, scene bounds or the viewport under test.
function project(
  [left, top, right, bottom]: Bounds,
  [width, height]: Point,
  [x, y]: Point,
): Point {
  const w = right - left + 0.3;
  const h = bottom - top + 0.3;
  const scale = Math.min(width / w, height / h);
  return [
    (width - w * scale) / 2 + (x - left + 0.15) * scale,
    (height - h * scale) / 2 + (y - top + 0.15) * scale,
  ];
}

function measure(page: Page, backend: Backend) {
  return page.locator(`#${backend}`).evaluate((host) => {
    const origin = host.getBoundingClientRect();
    return Array.from(
      host.querySelectorAll<HTMLElement | SVGElement>(
        "[data-key-id][aria-pressed]",
      ),
      (key) => {
        const corners: [number, number][] = [];
        for (const [u, v] of [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
        ] as const) {
          if (key instanceof SVGElement) {
            const hit =
              key.querySelector<SVGGraphicsElement>('[data-part="hit"]')!;
            const { x, y, width, height } = hit.getBBox();
            const point = new DOMPoint(
              x + u * width,
              y + v * height,
            ).matrixTransform(hit.getScreenCTM()!);
            corners.push([point.x - origin.x, point.y - origin.y]);
          } else {
            // The button's axis-aligned screen box would hide rotation direction.
            const anchor = document.createElement("span");
            anchor.style.cssText = `position:absolute;width:0;height:0;left:${u * 100}%;top:${v * 100}%`;
            key.append(anchor);
            const { x, y } = anchor.getBoundingClientRect();
            anchor.remove();
            corners.push([x - origin.x, y - origin.y]);
          }
        }
        return {
          id: key.dataset.keyId,
          corners,
          label: key.querySelector('text, [data-part="legend"]')?.textContent,
        };
      },
    );
  });
}

function distance([x, y]: Point, [u, v]: Point) {
  return Math.hypot(x - u, y - v);
}

async function checkRendered(
  page: Page,
  bounds: Bounds,
  keys: readonly Key[],
  layout: string,
  probes: readonly Probe[],
) {
  for (const dimensions of size) {
    await page.setViewportSize({
      width: dimensions[0] === 530 ? 1280 : 375,
      height: 600,
    });
    await page.evaluate(
      async ({ backends, dimensions: [width, height] }) => {
        for (const backend of backends)
          Object.assign(document.getElementById(backend)!.style, {
            width: `${width}px`,
            height: `${height}px`,
          });
        // Layout and ResizeObserver delivery must settle after changing the same hosts.
        await new Promise<void>((done) =>
          requestAnimationFrame(() => requestAnimationFrame(() => done())),
        );
      },
      { backends, dimensions },
    );
    const [svg, html] = await Promise.all(
      backends.map((backend) => measure(page, backend)),
    );
    for (const [i, observed] of [svg!, html!].entries()) {
      const backend = backends[i]!;
      expect(
        observed.map(({ id }) => id),
        `${layout} ${backend} DOM order`,
      ).toEqual(keys.map(({ id }) => id));
      for (const [index, { id, corners, label }] of keys.entries()) {
        expect(
          observed[index]!.label,
          `${layout} ${backend} ${id} legend`,
        ).toBe(label);
        for (const [corner, point] of corners.entries()) {
          const where = `${layout} ${id} corner ${corner}, ${dimensions.join("×")} CSS px`;
          expect(
            distance(
              observed[index]!.corners[corner]!,
              project(bounds, dimensions, point),
            ),
            `${backend} ${where}`,
          ).toBeLessThanOrEqual(0.5);
          if (backend === "html")
            expect(
              distance(
                observed[index]!.corners[corner]!,
                svg![index]!.corners[corner]!,
              ),
              `SVG–HTML ${where}`,
            ).toBeLessThanOrEqual(0.5);
        }
      }
      for (const [world, hit] of probes) {
        const relative = project(bounds, dimensions, world);
        const { x, y, target } = await page
          .locator(`#${backend}`)
          .evaluate((host, [dx, dy]) => {
            const box = host.getBoundingClientRect();
            const x = box.x + dx;
            const y = box.y + dy;
            const target =
              document
                .elementFromPoint(x, y)
                ?.closest("[data-key-id][aria-pressed]")
                ?.getAttribute("data-key-id") ?? null;
            (window as unknown as TestWindow).activations.length = 0;
            return { x, y, target };
          }, relative);
        const where = `${layout} ${backend} (${world.join(", ")}), ${dimensions.join("×")} CSS px`;
        expect(target, `${where} browser target`).toBe(hit);
        await page.mouse.click(x, y);
        const activations = await page.evaluate(
          () => (window as unknown as TestWindow).activations,
        );
        expect(activations, `${where} activations`).toMatchObject(
          hit
            ? [{ backend, event: { elementId: hit, layout, input: "pointer" } }]
            : [],
        );
      }
    }
  }
}

async function checkBoard(
  page: Page,
  input: unknown,
  format: "native" | "qmk",
  layout: string,
  bounds: Bounds,
  keys: readonly Key[],
  probes: readonly Probe[],
  name = layout,
) {
  expect(await load(page, input, format, name, probes)).toEqual({
    layout,
    bounds: bounds.map((value) => expect.closeTo(value, 8)),
    order: keys.map(({ id }) => id),
    hits: probes.map(([, id]) => id),
  });
  await checkRendered(page, bounds, keys, layout, probes);
}

test("P4.4 F01 native and QMK preserve ordered labeled squares and their hits", async ({
  page,
}) => {
  const outside = await open(page);
  const { f01 } = synthetic;
  for (const format of ["native", "qmk"] as const) {
    const isQmk = format === "qmk";
    const keys = f01.worldOrigins.map(([x, y], i) =>
      rect(
        isQmk ? `m${f01.matrix[i]!.join("-")}` : f01.ids[i]!,
        x!,
        y!,
        1,
        1,
        f01.defaultLegends[format][i],
      ),
    );
    const probes: Probe[] = keys.map(({ id }, i) => {
      const [x, y] = f01.worldOrigins[i]!;
      return [[x! + 0.5, y! + 0.5], id];
    });
    probes.push([[3.125, 1.5], null]);
    await checkBoard(
      page,
      isQmk ? padQmk : padNative,
      format,
      isQmk ? "LAYOUT_pad" : padNative.defaultLayout,
      [0, 0, 3, 2],
      keys,
      probes,
    );
  }
  expect(outside).toEqual([]);
});

for (const variant of ["ansi", "iso"] as const) {
  test(`P4.4 WT60-D ${variant.toUpperCase()} renders the independently authored rows in source order`, async ({
    page,
  }) => {
    const outside = await open(page);
    const native = wt60NativeReference(variant);
    const elements = native.layouts[0]!.elements;
    const iso = variant === "iso";
    expect(elements).toHaveLength(iso ? 62 : 61);
    for (const format of ["native", "qmk"] as const) {
      const isQmk = format === "qmk";
      const order = elements.slice();
      if (iso && isQmk) order.splice(40, 0, order.splice(27, 1)[0]!);
      const keys = order.map(
        ({ id, shape, pose: { x, y }, address, legends }) => {
          if (address?.kind !== "matrix")
            throw new Error("Expected WT60-D matrix address");
          const key = isQmk ? `m${address.row}-${address.col}` : id;
          const label = legends![0]!.text;
          if (iso && id === "enter")
            return isQmk
              ? rect(key, 13.75, 1, 1.25, 2, label)
              : rect(key, 13.5, 1, 1.5, 2, label);
          if (shape.type !== "rect")
            throw new Error("Expected WT60-D rectangle");
          return rect(key, x, y, shape.w, shape.h, label);
        },
      );
      const probes: Probe[] = iso
        ? [
            [[13.625, 1.5], isQmk ? null : "enter"],
            [[13.625, 2.5], isQmk ? "m2-12" : "hash"],
            [[14.375, 2.5], isQmk ? "m1-13" : "enter"],
          ]
        : [
            [[0.875, 2.5], isQmk ? "m2-0" : "caps-lock"],
            [[13.875, 2.5], isQmk ? "m2-12" : "enter"],
            [[7, 4.5], isQmk ? "m4-3" : "space"],
          ];
      probes.push([[15.125, 1.5], null]);
      await checkBoard(
        page,
        isQmk ? wt60 : native,
        format,
        isQmk ? `LAYOUT_60_${variant}` : native.defaultLayout,
        [0, 0, 15, 5],
        keys,
        probes,
      );
      if (iso) {
        for (const backend of backends) {
          const host = page.locator(`#${backend}`);
          await host
            .locator(`[data-key-id="${isQmk ? "m2-12" : "right-bracket"}"]`)
            .focus();
          await page.keyboard.press("Tab");
          await expect(
            host.getByRole("button", { name: "Enter", exact: true }),
          ).toBeFocused();
        }
      }
    }
    if (iso) {
      const physical = native.layouts[0]!;
      const isolated = {
        ...native,
        layouts: [
          {
            ...physical,
            elements: physical.elements.filter(({ id }) => id === "enter"),
          },
        ],
      };
      await checkBoard(
        page,
        isolated,
        "native",
        native.defaultLayout,
        [13.5, 1, 15, 3],
        [rect("enter", 13.5, 1, 1.5, 2, "Enter")],
        [
          [[13.625, 1.5], "enter"],
          [[13.625, 2.5], null],
          [[14.375, 2.5], "enter"],
        ],
      );
    }
    expect(outside).toEqual([]);
  });
}

const planckVariants = [
  ["LAYOUT_ortho_4x12", 48, ["m7-4", "m7-5", "m7-0", "m7-1"]],
  ["LAYOUT_planck_1x2uC", 47, ["m7-4", "m7-0", "m7-0", "m7-1"]],
  ["LAYOUT_planck_1x2uL", 47, ["m7-5", "m7-5", "m7-0", "m7-1"]],
  ["LAYOUT_planck_1x2uR", 47, ["m7-4", "m7-5", "m7-1", "m7-1"]],
  ["LAYOUT_planck_2x2u", 46, ["m7-5", "m7-5", "m7-1", "m7-1"]],
] as const;

for (const [layout, count, hits] of planckVariants) {
  test(`P4.4 Planck ${layout} renders ${count} keys and the sourced bottom row`, async ({
    page,
  }) => {
    const outside = await open(page);
    const keys = matrixRects(planck.layouts[layout].layout);
    expect(keys).toHaveLength(count);
    await checkBoard(
      page,
      planck,
      "qmk",
      layout,
      [0, 0, 12, 4],
      keys,
      hits.map((id, i) => [[4.5 + i, 3.5], id]),
      layout === "LAYOUT_planck_1x2uC" ? "LAYOUT_planck_mit" : layout,
    );
    expect(outside).toEqual([]);
  });
}

test("P4.4 Lily58 keeps both staggered halves, vertical thumbs and the gap", async ({
  page,
}) => {
  const outside = await open(page);
  const keys = matrixRects(lily58.layouts.LAYOUT.layout);
  expect(keys).toHaveLength(58);
  await checkBoard(page, lily58, "qmk", "LAYOUT", [0, 0, 16.5, 5.75], keys, [
    [[2.5, 0.25], "m0-2"],
    [[13.875, 0.25], "m5-2"],
    [[6.5, 5.5], "m4-4"],
    [[10, 5.5], "m9-4"],
    [[8.25, 3.25], null],
    [[8.25, 5.5], null],
  ]);
  expect(outside).toEqual([]);
});

test("P4.4 explicit asymmetric QMK pivots resize correctly; incomplete geometry keeps both views intact", async ({
  page,
}) => {
  const outside = await open(page);
  const layout = "LAYOUT_asymmetric";
  const input = {
    layouts: {
      [layout]: {
        layout: [
          {
            x: 3,
            y: 0,
            w: 1.5,
            h: 0.75,
            r: -90,
            rx: 2,
            ry: 0.5,
            matrix: [0, 3],
            label: "CW? <b>No</b>",
          },
          { x: -2.5, y: -0.5, w: 2, h: 1.5, r: 30, rx: -3, ry: -1.5 },
          { x: 0, y: 1, label: "Flat" },
        ],
      },
    },
  };
  // First pivot maps each relative (dx, dy) to (dy, −dx). Second
  // starts at (+0.5, +1) relative to its pivot and turns clockwise by 30°.
  const tilted = (dx: number, dy: number): Point => [
    -3 + (dx * Math.sqrt(3)) / 2 - dy / 2,
    -1.5 + dx / 2 + (dy * Math.sqrt(3)) / 2,
  ];
  const oblique = [
    tilted(0.5, 1),
    tilted(2.5, 1),
    tilted(2.5, 2.5),
    tilted(0.5, 2.5),
  ];
  const keys = [
    {
      id: "m0-3",
      corners: [
        [1.5, -0.5],
        [1.5, -2],
        [2.25, -2],
        [2.25, -0.5],
      ] as const,
      label: "CW? <b>No</b>",
    },
    { id: "p1", corners: oblique },
    rect("p2", 0, 1, 1, 1, "Flat"),
  ];
  const bounds: Bounds = [oblique[3]![0], -2, 2.25, 2];
  const probes: Probe[] = [
    [[1.875, -1.25], "m0-3"],
    [tilted(1.5, 1.75), "p1"],
    [[0.5, 1.5], "p2"],
    [[2.125, 0.25], null],
    [tilted(2.7, 2.1), null],
  ];
  await checkBoard(page, input, "qmk", layout, bounds, keys, probes);
  const malformed = structuredClone(input);
  Reflect.deleteProperty(malformed.layouts[layout]!.layout[0]!, "ry");
  const roots = page.locator('[role="group"]');
  const before = await roots.evaluateAll((nodes) =>
    nodes.map((node) => node.outerHTML),
  );
  const unresolved = {
    layouts: { [layout]: { ...input.layouts[layout], json_layout: false } },
  };
  for (const [draft, path] of [
    [malformed, "layout/0/ry"],
    [unresolved, "json_layout"],
  ] as const) {
    expect(await load(page, draft, "qmk", layout)).toEqual({
      diagnostics: [
        expect.objectContaining({
          code: "INVALID_INPUT",
          severity: "error",
          path: `/layouts/${layout}/${path}`,
        }),
      ],
    });
  }
  expect(
    await roots.evaluateAll((nodes) => nodes.map((node) => node.outerHTML)),
  ).toEqual(before);
  await checkRendered(page, bounds, keys, layout, probes);
  await checkBoard(page, input, "qmk", layout, bounds, keys, probes);
  expect(outside).toEqual([]);
});
