import { expect, test, type Page } from "@playwright/test";
import type { KeyEvent, SvgRenderer } from "../../src/renderers/svg.js";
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
  renderer: SvgRenderer;
  mountAgain: () => void;
  reverseOrder: () => void;
};
const origin = "http://127.0.0.1:4174";
const host = "#host";
const board = `${host} > svg`;

async function open(page: Page) {
  await page.setViewportSize({ width: 1280, height: 800 });
  const url = origin + "/svg-test.html";
  await page.route(url, (route) =>
    route.fulfill({
      contentType: "text/html",
      body: `
    <!doctype html><title>SVG contract</title>
    <script type="importmap">{"imports":{"keyviz/core":"/lib/core.js","keyviz/adapters":"/lib/adapters.js","keyviz/renderers/svg":"/lib/svg.js"}}</script>
    <button id="before">Before</button>
    <div id="host" style="width:530px;height:380px"></div>
    <button id="after">After</button>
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
      const svg = "keyviz/renderers/svg";
      const { parseNative, parseKeymap } = (await import(
        adapters
      )) as typeof import("../../src/adapters/index.js");
      const { createState, reduceState, compileScene } = (await import(
        core
      )) as typeof import("../../src/core/index.js");
      const { SvgRenderer } = (await import(
        svg
      )) as typeof import("../../src/renderers/svg.js");
      const native = parseNative(layout);
      if (!native.ok) throw new Error(JSON.stringify(native.diagnostics));
      const map = keymap && parseKeymap(keymap, native.value);
      if (map && !map.ok) throw new Error(JSON.stringify(map.diagnostics));
      let state = createState({
        layout: native.value,
        ...(map && { keymap: map.value }),
      });
      const container = document.querySelector<HTMLElement>("#host")!;
      container.style.width = `${size[0]}px`;
      container.style.height = `${size[1]}px`;
      w.renderer?.dispose();
      const renderer = new SvgRenderer();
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
) {
  const points = await page.locator(board).evaluate(
    (svg, { id, local }) => {
      const group = [
        ...svg.querySelectorAll<SVGGElement>("[data-key-id]"),
      ].find((node) => node.dataset.keyId === id)!;
      const matrix = group.getScreenCTM()!;
      const { x, y } = svg.getBoundingClientRect();
      return local.map(([u, v]) => {
        const point = new DOMPoint(u, v).matrixTransform(matrix);
        return [point.x - x, point.y - y];
      });
    },
    { id, local },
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

test("SvgRenderer draws the paired authored contour and projects it through resize", async ({
  page,
}) => {
  await open(page);
  await mount(page, pairedLayout, pairedMap);
  const svg = page.locator(board);
  const viewBox = await svg.evaluate((node: SVGSVGElement) => {
    const { x, y, width, height } = node.viewBox.baseVal;
    return [x, y, width, height];
  });
  for (const [index, value] of [-0.65, -0.15, 5.3, 3.8].entries())
    expect(viewBox[index]).toBeCloseTo(value, 6);
  const enter = svg.locator('[data-key-id="k2"]');
  const vertices = await enter
    .locator("path")
    .first()
    .evaluate((node: SVGPathElement) =>
      [...node.getAttribute("d")!.matchAll(/(-?[\d.]+)[ ,]+(-?[\d.]+)/g)].map(
        ([, x, y]) => [Number(x), Number(y)],
      ),
    );
  expect(vertices).toEqual(paired.geometry.k2LocalContour);
  const outline = paired.geometry.k2LocalContour;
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
    await landmarks(
      page,
      "k2",
      outline,
      outline.map((local) => project(pairedBounds, size, enterWorld(local))),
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
    const nativeHits = await svg.evaluate(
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
      probes.map(({ world }) => project(pairedBounds, size, world)),
    );
    expect(nativeHits).toEqual(probes.map(({ id }) => id));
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
  await pickCss(page, [115, 315], "space-right", [0.5, 3]);
});

test("SvgRenderer matches isolated concavity, orthogonal and oblique pivots, overlap and empty scenes", async ({
  page,
}) => {
  await open(page);
  for (const [layout, fixture, size] of [
    [iso, matrix.f03, pairedSize],
    [pivot, matrix.f07, pairedSize],
    [overlap, matrix.f17, [660, 410]],
  ] as const) {
    await mount(page, layout, undefined, [...size]);
    await worldPicks(page, padded(fixture.contentBounds), size, fixture.picks);
  }
  const f17 = page.locator(board);
  await expect(f17.locator("[data-key-id]")).toHaveCount(5);
  await expect(f17.getByRole("button")).toHaveCount(3);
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

test("SvgRenderer draws and picks all F20–F27 fixture layouts", async ({
  page,
}) => {
  await open(page);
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
      const svg = page.locator(board);
      await expect(svg.getByRole("button")).toHaveCount(fixture.count);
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

test("SvgRenderer keeps keys and focus while updating and handles once-only activation and teardown", async ({
  page,
}) => {
  await open(page);
  await mount(page, pairedLayout, pairedMap);
  const key = page.locator(board).locator('[data-key-id="k1"]');
  const space = page.locator(board).locator('[data-key-id="space"]');
  const knob = page.locator(board).locator('[data-key-id="encoder-0"]');
  await expect(key).toHaveAccessibleName("Q, Ctrl");
  await page.locator("#before").focus();
  await page.keyboard.press("Tab");
  await expect(key).toBeFocused();
  await expect(key.locator('[data-part="focus"]')).toHaveCSS(
    "visibility",
    "visible",
  );
  await expect(key.locator('[data-part="focus"]')).toHaveCSS(
    "stroke-width",
    "2px",
  );
  await key.evaluate((node) => node.setAttribute("data-test-retained", "yes"));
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
  await expect(key.locator('[data-part="focus"]')).toHaveCSS(
    "visibility",
    "hidden",
  );
  await page.keyboard.up("Space");
  expect(await events(page, "activate")).toHaveLength(2);
  expect((await events(page, "release")).at(-1)).toMatchObject({
    elementId: "space",
    key: " ",
  });

  await page.evaluate(() => (window as unknown as EventWindow).reverseOrder());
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
    const old = container.querySelector("svg")!;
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

test("SvgRenderer keeps both touch presses when the second key takes focus", async ({
  page,
}) => {
  await open(page);
  await mount(page, pairedLayout, pairedMap);
  const svg = page.locator(board);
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

  await expect(svg.locator('[data-key-id="encoder-0"]')).toBeFocused();
  expect(await events(page, "blur")).toMatchObject([
    { elementId: "k1", input: "pointer" },
  ]);
  const presses = await events(page, "press");
  expect(presses).toMatchObject([
    { elementId: "k1", input: "pointer", pointerId: expect.any(Number) },
    { elementId: "encoder-0", input: "pointer", pointerId: expect.any(Number) },
  ]);
  const pointerIds = presses.map(({ pointerId }) => pointerId!);
  expect(new Set(pointerIds).size).toBe(2);
  expect(await events(page, "release")).toEqual([]);
  expect(await events(page, "activate")).toEqual([]);
  expect(
    await svg.evaluate(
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
    (await events(page, "activate")).map(({ elementId }) => elementId).sort(),
  ).toEqual(["encoder-0", "k1"]);
});

test("SvgRenderer balances pointer cancellation, off-key release and disposal without activation", async ({
  page,
}) => {
  await open(page);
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

test("SvgRenderer keeps hostile text literal and clip references local across mounts", async ({
  page,
}) => {
  await open(page);
  const input = structuredClone(literal);
  const hostile = '</text><image href="/unexpected" onload="alert(1)"> & ⌨️';
  input.layouts[0]!.elements[0]!.legends[0]!.text = hostile;
  const requests: string[] = [];
  page.on("request", (request) =>
    requests.push(new URL(request.url()).pathname),
  );
  await mount(page, input);
  const outcome = await page.evaluate(async () => {
    const entry = "keyviz/renderers/svg";
    const core = "keyviz/core";
    const { SvgRenderer } = (await import(
      entry
    )) as typeof import("../../src/renderers/svg.js");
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
    const second = new SvgRenderer();
    const container = document.createElement("div");
    Object.assign(container.style, { width: "230px", height: "180px" });
    second.mount(container, compileScene(createState({ layout })), {
      interactive: false,
    });
    document.body.append(container);
    const roots = [...document.querySelectorAll("svg")];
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
          ({ namespaceURI }) => namespaceURI === "http://www.w3.org/2000/svg",
        ),
      ),
    };
  });
  expect(outcome.namespaced).toBe(true);
  expect(outcome.ids.length).toBeGreaterThanOrEqual(6);
  expect(new Set(outcome.ids).size).toBe(outcome.ids.length);
  for (const references of outcome.references) {
    expect(references.length).toBeGreaterThanOrEqual(2);
    expect(references.every(Boolean)).toBe(true);
  }
  const svg = page.locator(board);
  await expect(svg.locator("text")).toHaveText([
    hostile,
    "first line",
    "second line ⌨️",
  ]);
  await expect(svg.getByRole("button")).toHaveAccessibleName(
    `${hostile}, first line second line ⌨️`,
  );
  await expect(page.locator("svg").nth(1).getByRole("button")).toHaveCount(0);
  await expect(
    page.locator("svg image, svg script, svg foreignObject, svg b"),
  ).toHaveCount(0);
  expect(requests).not.toContain("/unexpected");
});
