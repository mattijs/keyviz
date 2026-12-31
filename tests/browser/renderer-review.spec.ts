import { readFile } from "node:fs/promises";
import process from "node:process";
import { expect, test, type Locator, type Page } from "@playwright/test";

const url = "http://127.0.0.1:4174/renderers/review/";
const backends = ["SVG", "HTML"] as const;
type Backend = (typeof backends)[number];
type Point = readonly [number, number];
type Rect = readonly [number, number, number, number];
const corners = ([left, top, right, bottom]: Rect): Point[] => [
  [left, top],
  [right, top],
  [right, bottom],
  [left, bottom],
];

// World coordinates derived from the native fixture rows and dimensions, not
// from compileScene, a rendered viewBox, or a renderer's projection. Sonsei
// extrema/corners use the source pixels / 65 rotated ±10° about each group pivot.
const boards = [
  {
    name: "Zoom65",
    id: "zoom65",
    count: 67,
    bounds: [0, 0, 16, 5],
    landmarks: {
      k0: corners([0, 0, 1, 1]),
      k13: corners([13, 0, 15, 1]),
      k14: corners([15, 0, 16, 1]),
      k61: corners([3.75, 4, 10, 5]),
      k66: corners([15, 4, 16, 5]),
    },
  },
  {
    name: "Prophet",
    id: "prophet",
    count: 58,
    bounds: [2.5, 1.25, 17.5, 6.25],
    landmarks: {
      p2: corners([2.5, 1.25, 3.5, 2.25]),
      p15: corners([15.5, 1.25, 17.5, 2.25]),
      p31: corners([2.5, 3.25, 4.25, 4.25]),
      p78: corners([6.5, 5.25, 13.5, 6.25]),
      p81: corners([16, 5.25, 17.5, 6.25]),
    },
  },
  {
    name: "Sonsei",
    id: "sonsei",
    count: 56,
    bounds: [2.512504699, 1.183888662, 17.01314322, 7.358601178],
    landmarks: {
      k0: [
        [3.185725326, 1.266308159],
        [4.049325971, 1.418584253],
        [3.897049877, 2.282184898],
        [3.033449232, 2.129908804],
      ],
      k51: [
        [8.42493789, 6.283073035],
        [9.288538535, 6.435349129],
        [9.13626244, 7.298949774],
        [8.272661795, 7.14667368],
      ],
      k56: [
        [9.976872769, 6.495000533],
        [10.840473414, 6.342724438],
        [10.992749508, 7.206325083],
        [10.129148863, 7.358601178],
      ],
      k57: [
        [10.675643965, 6.028105464],
        [11.53924461, 5.87582937],
        [11.691520704, 6.739430015],
        [10.827920059, 6.891706109],
      ],
    },
  },
] as const satisfies readonly {
  name: string;
  id: string;
  count: number;
  bounds: Rect;
  landmarks: Record<string, readonly Point[]>;
}[];
type Board = (typeof boards)[number];
const [zoom65, prophet, sonsei] = boards;
const area = (page: Page, board: Board, backend: Backend) =>
  page.getByRole("region", { name: `${board.name} ${backend} scroll area` });
const key = (view: Locator, id: string) =>
  view.locator(`[data-key-id="${id}"]`);
const status = (page: Page, board: Board) =>
  page.locator(`#${board.id}`).getByRole("status");
const layer = (page: Page) => page.getByLabel("Sonsei layer");
const mode = (page: Page) => page.getByLabel("Color mode");

async function open(page: Page, width = 1280, standalone = false) {
  const failures: string[] = [];
  await page.route(/.*/, (route) => {
    const request = new URL(route.request().url());
    if (request.origin === new URL(url).origin || request.protocol === "data:")
      return route.continue();
    failures.push(`External request ${request.href}`);
    return route.abort();
  });
  page.on("pageerror", (error) => failures.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") failures.push(message.text());
  });
  await page.setViewportSize({ width, height: 900 });
  expect((await page.goto(standalone ? url + "example.html" : url))?.ok()).toBe(
    true,
  );
  for (const board of boards)
    for (const backend of backends)
      await expect(area(page, board, backend).getByRole("button")).toHaveCount(
        board.count,
      );
  return failures;
}

function project(board: Board, pixelsPerUnit: number, [x, y]: Point): Point {
  return [
    (x - board.bounds[0] + 0.15) * pixelsPerUnit,
    (y - board.bounds[1] + 0.15) * pixelsPerUnit,
  ];
}

async function measure(
  view: Locator,
  board: Board,
  backend: Backend,
  pixelsPerUnit: number,
) {
  const ids = Object.keys(board.landmarks);
  const observed = await view.evaluate(
    (scroll, { backend, ids }) => {
      const mount = scroll
        .querySelector(".view-mount")!
        .getBoundingClientRect();
      const landmarks = ids.map((id) => {
        const key = scroll.querySelector(`[data-key-id="${id}"]`)!;
        if (backend === "SVG") {
          const hit =
            key.querySelector<SVGGraphicsElement>('[data-part="hit"]')!;
          const { x, y, width, height } = hit.getBBox();
          const matrix = hit.getScreenCTM()!;
          return [
            [x, y],
            [x + width, y],
            [x + width, y + height],
            [x, y + height],
          ].map(([x, y]) => {
            const p = new DOMPoint(x, y).matrixTransform(matrix);
            return [p.x - mount.x, p.y - mount.y];
          });
        }
        // A rect's AABB would lose rotation direction. Zero-size anchors show
        // where the HTML button's actual transformed local corners landed.
        const anchors = [
          [0, 0],
          [100, 0],
          [100, 100],
          [0, 100],
        ].map(([x, y]) => {
          const anchor = document.createElement("span");
          anchor.style.cssText = `position:absolute;width:0;height:0;left:${x}%;top:${y}%`;
          key.append(anchor);
          const position = anchor.getBoundingClientRect();
          anchor.remove();
          return [position.x - mount.x, position.y - mount.y];
        });
        return anchors;
      });
      return { size: [mount.width, mount.height], landmarks };
    },
    { backend, ids },
  );
  const [x1, y1, x2, y2] = board.bounds;
  const [width, height] = observed.size;
  expect(
    Math.abs(width! - (x2 - x1 + 0.3) * pixelsPerUnit),
  ).toBeLessThanOrEqual(0.5);
  expect(
    Math.abs(height! - (y2 - y1 + 0.3) * pixelsPerUnit),
  ).toBeLessThanOrEqual(0.5);
  const errors = observed.landmarks.flatMap((landmarks, keyIndex) => {
    const id = ids[keyIndex]!;
    const authored = (board.landmarks as Record<string, readonly Point[]>)[id]!;
    return landmarks.map(([x, y], corner) => {
      const [px, py] = project(board, pixelsPerUnit, authored[corner]!);
      const error = Math.hypot(x! - px, y! - py);
      expect(
        error,
        `${board.name} ${backend} ${id} corner ${corner} CSS px`,
      ).toBeLessThanOrEqual(0.5);
      return error;
    });
  });
  return { points: observed.landmarks.flat(), error: Math.max(...errors) };
}

async function expectLegendFits(view: Locator, backend: Backend, id: string) {
  const legend = key(view, id).locator(
    backend === "SVG" ? "text" : '[data-part="legend"] > span',
  );
  await expect(legend).toHaveText("Backspace");
  const overhang = await legend.evaluate((text) => {
    const line = text.parentElement!;
    if (
      text instanceof SVGGraphicsElement &&
      line instanceof SVGGraphicsElement
    ) {
      const clip = document
        .getElementById(line.getAttribute("clip-path")!.slice(5, -1))!
        .querySelector<SVGRectElement>("rect")!;
      // Firefox reports an empty getBBox() for the rect in the clipPath.
      // Read the clip's local extents and the independently drawn text box.
      const left = clip.x.baseVal.value;
      const right = left + clip.width.baseVal.value;
      const glyphs = text.getBBox();
      const screenX = (x: number, node: SVGGraphicsElement) =>
        new DOMPoint(x, 0).matrixTransform(node.getScreenCTM()!).x;
      return Math.max(
        screenX(left, line) - screenX(glyphs.x, text),
        screenX(glyphs.x + glyphs.width, text) - screenX(right, line),
      );
    }
    const ink = text.getBoundingClientRect();
    const box = line.getBoundingClientRect();
    return Math.max(box.left - ink.left, ink.right - box.right);
  });
  expect(overhang, `${backend} ${id} Backspace overhang`).toBeLessThanOrEqual(
    0.5,
  );
}

async function expectContrast(view: Locator, backend: Backend, ids: string[]) {
  for (const id of ids) {
    const ratio = await key(view, id).evaluate((control, backend) => {
      const svg = backend === "SVG";
      const face = control.querySelector(
        svg ? '[data-part="body"]' : ".keyviz-html-face",
      )!;
      const legend = control.querySelector(
        svg ? "text" : '[data-part="legend"] > span',
      )!;
      const luminance = (rgb: string) =>
        rgb
          .match(/\d+/g)!
          .map((channel, i) => {
            const srgb = Number(channel) / 255;
            const linear =
              srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
            return linear * [0.2126, 0.7152, 0.0722][i]!;
          })
          .reduce((sum, value) => sum + value, 0);
      const colors = [
        luminance(
          svg
            ? getComputedStyle(face).fill
            : getComputedStyle(face).backgroundColor,
        ),
        luminance(
          svg ? getComputedStyle(legend).fill : getComputedStyle(legend).color,
        ),
      ];
      return (Math.max(...colors) + 0.05) / (Math.min(...colors) + 0.05);
    }, backend);
    expect(ratio, `${backend} ${id} legend contrast`).toBeGreaterThanOrEqual(
      4.5,
    );
  }
}

for (const width of [375, 1280]) {
  for (const palette of ["light", "dark"]) {
    test(`P3.5 measures rendered SVG and HTML at ${width}px in ${palette}`, async ({
      page,
    }, info) => {
      const failures = await open(page, width, width === 375);
      await mode(page).selectOption(palette);
      const background =
        palette === "dark" ? "rgb(21, 25, 31)" : "rgb(245, 246, 248)";
      const errors: number[] = [];
      const gaps: number[] = [];
      for (const board of boards) {
        const svg = area(page, board, "SVG");
        const html = area(page, board, "HTML");
        const [a, b] = [
          (await svg.boundingBox())!,
          (await html.boundingBox())!,
        ];
        if (width === 375) {
          expect(a.x).toBe(b.x);
          expect(b.y).toBeGreaterThan(a.y + a.height);
        } else {
          expect(a.y).toBe(b.y);
          expect(b.x).toBeGreaterThan(a.x + a.width);
        }
        const measurements = [];
        for (const backend of backends) {
          const view = area(page, board, backend);
          await expect(view.getByRole("group")).toHaveCSS(
            "background-color",
            background,
          );
          expect(
            await view.evaluate((node) => node.scrollWidth > node.clientWidth),
          ).toBe(true);
          const measurement = await measure(view, board, backend, 44);
          measurements.push(measurement.points);
          errors.push(measurement.error);
          if (board === zoom65 || board === prophet)
            await expectLegendFits(
              view,
              backend,
              board === zoom65 ? "k13" : "p15",
            );
          await expectContrast(
            view,
            backend,
            board === zoom65
              ? ["k0", "k1", "k13", "k14"]
              : board === prophet
                ? ["p31"]
                : ["k56"],
          );
        }
        const [svgPoints, htmlPoints] = measurements;
        for (const [i, [sx, sy]] of svgPoints!.entries()) {
          const [hx, hy] = htmlPoints![i]!;
          const gap = Math.hypot(sx! - hx!, sy! - hy!);
          expect(
            gap,
            `${board.name} SVG–HTML corner ${i} CSS px`,
          ).toBeLessThanOrEqual(0.5);
          gaps.push(gap);
        }
      }
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBe(width);
      info.annotations.push({
        type: "geometry",
        description: `Max corner error: ${Math.max(...errors).toFixed(4)} CSS px; SVG–HTML gap: ${Math.max(...gaps).toFixed(4)} CSS px`,
      });
      expect(failures).toEqual([]);

      if (process.env.KEYVIZ_REVIEW_SCREENSHOTS === "1") {
        for (const fraction of [0, 0.5, 1]) {
          await page.locator(".view-scroll").evaluateAll((views, ratio) => {
            for (const view of views)
              view.scrollLeft = (view.scrollWidth - view.clientWidth) * ratio;
          }, fraction);
          await page.screenshot({
            path: info.outputPath(`review-${width}-${palette}-${fraction}.png`),
            fullPage: true,
          });
        }
      }
    });
  }
}

async function point(
  view: Locator,
  board: Board,
  world: Point,
  expectedHit: string | null,
) {
  await view.scrollIntoViewIfNeeded();
  const [x, y] = project(board, 44, world);
  const screen = await view.evaluate(
    (scroll, [x, y]) => {
      scroll.scrollLeft = x - scroll.clientWidth / 2;
      const mount = scroll
        .querySelector(".view-mount")!
        .getBoundingClientRect();
      const px = mount.x + x;
      const py = mount.y + y;
      const hit =
        document
          .elementFromPoint(px, py)
          ?.closest("[data-key-id][aria-pressed]")
          ?.getAttribute("data-key-id") ?? null;
      return { px, py, hit };
    },
    [x, y] as const,
  );
  expect(screen.hit, `${board.name} native hit at ${world.join(", ")}`).toBe(
    expectedHit,
  );
  await view.page().mouse.click(screen.px, screen.py);
}

for (const backend of backends) {
  test(`P3.5 ${backend} activates circles and thumb overlaps, not WKL blockers or gaps`, async ({
    page,
  }) => {
    const failures = await open(page);
    const zoom = area(page, zoom65, backend);
    await point(zoom, zoom65, [15.08, 0.08], null);
    await point(zoom, zoom65, [12.75, 4.5], null);
    await expect(status(page, zoom65)).toHaveText(
      "Selected: none · 0 activations",
    );
    await point(zoom, zoom65, [15.5, 0.08], "k14");
    await expect(status(page, zoom65)).toHaveText(
      `Selected: Vol (k14) · 1 activation · ${backend} / pointer / k14`,
    );
    for (const target of backends)
      await expect(key(area(page, zoom65, target), "k14")).toHaveAttribute(
        "aria-pressed",
        "true",
      );

    const wkl = area(page, prophet, backend);
    for (const id of ["p76", "p80"]) {
      await expect(key(wkl, id)).toHaveAttribute("aria-hidden", "true");
      await expect(key(wkl, id)).not.toHaveAttribute("tabindex");
    }
    await point(wkl, prophet, [4.5, 5.75], null);
    await point(wkl, prophet, [15.5, 5.75], null);
    await expect(status(page, prophet)).toHaveText(
      "Selected: none · 0 activations",
    );
    await point(wkl, prophet, [10, 5.75], "p78");
    await expect(status(page, prophet)).toContainText(
      "Space (p78) · 1 activation",
    );

    const split = area(page, sonsei, backend);
    await point(split, sonsei, [8.446365455, 6.560235381], "k51");
    await point(split, sonsei, [10.834196737, 6.617215274], "k57");
    await point(split, sonsei, [10.484811139, 6.850662808], "k56");
    for (const target of backends) {
      await expect(key(area(page, sonsei, target), "k56")).toHaveAccessibleName(
        "1056",
      );
      await expect(key(area(page, sonsei, target), "k56")).toHaveAttribute(
        "aria-pressed",
        "true",
      );
    }
    await expect(status(page, sonsei)).toHaveText(
      `Selected: 1056 (k56) · 3 activations · ${backend} / pointer / k56`,
    );
    await expect(layer(page).locator("option")).toHaveCount(10);
    await layer(page).focus();
    // Use native select type-ahead without opening a platform dropdown.
    await page.keyboard.press("1");
    await expect(layer(page)).toBeFocused();
    await expect(layer(page)).toHaveValue("1");
    await expect(page.locator("#sonsei-thumb")).toHaveText(
      "k56 · raw token 1116",
    );
    for (const target of backends) {
      await expect(key(area(page, sonsei, target), "k56")).toHaveAccessibleName(
        "1116",
      );
      await expect(key(area(page, sonsei, target), "k56")).toHaveAttribute(
        "aria-pressed",
        "true",
      );
    }
    await expect(status(page, zoom65)).toContainText(
      "Vol (k14) · 1 activation",
    );
    await expect(status(page, prophet)).toContainText(
      "Space (p78) · 1 activation",
    );
    expect(failures).toEqual([]);
  });
}

function ring(view: Locator, backend: Backend, id: string) {
  const control = key(view, id);
  return (backend === "SVG" ? control : control.locator("..")).locator(
    '[data-part="focus"]',
  );
}

async function edge(view: Locator, backend: Backend, id: string) {
  const control = key(view, id);
  return backend === "SVG"
    ? Number(
        await control
          .locator('[data-part="edge"]')
          .getAttribute("stroke-width"),
      )
    : control
        .locator(".keyviz-html-face")
        .evaluate((face) =>
          parseFloat(
            getComputedStyle(face).getPropertyValue("--keyviz-html-edge-size"),
          ),
        );
}

test("P3.5 local keyboard, hover, scroll, resize and reset keep pairs independent", async ({
  page,
}, info) => {
  const failures = await open(page, 375);
  for (const [backend, peer] of [
    ["SVG", "HTML"],
    ["HTML", "SVG"],
  ] as const) {
    const view = area(page, zoom65, backend);
    const sibling = area(page, zoom65, peer);
    await view.focus();
    await page.keyboard.press("ArrowRight");
    await expect
      .poll(() => view.evaluate((node) => node.scrollLeft))
      .toBeGreaterThan(0);
    await expect
      .poll(() => sibling.evaluate((node) => node.scrollLeft))
      .toBe(0);
    await view.evaluate((node) => {
      node.scrollLeft = 0;
    });
    await page.keyboard.press("Tab");
    await expect(key(view, "k0")).toBeFocused();
    await expect(ring(view, backend, "k0")).toBeVisible();
    await expect(ring(sibling, peer, "k0")).toBeHidden();
    const normal = await edge(view, backend, "k0");
    const siblingNormal = await edge(sibling, peer, "k0");
    await key(view, "k0").hover();
    await expect.poll(() => edge(view, backend, "k0")).toBeGreaterThan(normal);
    const hovered = await edge(view, backend, "k0");
    await page.keyboard.down("Space");
    await expect.poll(() => edge(view, backend, "k0")).toBeGreaterThan(hovered);
    expect(await edge(sibling, peer, "k0")).toBe(siblingNormal);
    await expect(status(page, zoom65)).toHaveText(
      "Selected: none · 0 activations",
    );
    await page.keyboard.up("Space");
    await expect(status(page, zoom65)).toHaveText(
      `Selected: Esc (k0) · 1 activation · ${backend} / keyboard / k0`,
    );
    await page.keyboard.press("Tab");
    await expect(key(view, "k1")).toBeFocused();
    await expect(ring(view, backend, "k1")).toBeVisible();
    await expect(ring(view, backend, "k0")).toBeHidden();
    await expect(key(view, "k0")).toHaveAttribute("aria-pressed", "true");
    await expect(key(sibling, "k0")).toHaveAttribute("aria-pressed", "true");
    await expect(key(view, "k1")).toHaveAttribute("aria-pressed", "false");
    if (process.env.KEYVIZ_REVIEW_SCREENSHOTS === "1")
      await view.screenshot({
        path: info.outputPath(`focus-selected-${backend}.png`),
      });
    await page.keyboard.press("Escape");
    await expect(key(view, "k1")).toBeFocused();
    await expect(key(sibling, "k0")).toHaveAttribute("aria-pressed", "false");
    await page.keyboard.press("Enter");
    await expect(status(page, zoom65)).toContainText(
      "Selected: 1 (k1) · 2 activations",
    );
    await key(view, "k13").focus();
    await page.keyboard.press("Tab");
    await expect(key(view, "k14")).toBeFocused();
    const knobRing = ring(view, backend, "k14");
    await expect(knobRing).toBeVisible();
    const frame = (await view.boundingBox())!;
    const ringBox = (await knobRing.boundingBox())!;
    // Keep the backed ring inside the scrollport, not only inside the board.
    const backing = backend === "SVG" ? 2 : 4;
    expect(ringBox.x - frame.x).toBeGreaterThanOrEqual(backing);
    expect(
      frame.x + frame.width - ringBox.x - ringBox.width,
    ).toBeGreaterThanOrEqual(backing);
    if (process.env.KEYVIZ_REVIEW_SCREENSHOTS === "1")
      await view.screenshot({
        path: info.outputPath(`focus-knob-${backend}.png`),
      });
    await page.getByRole("button", { name: "Reset review" }).click();
  }
  await mode(page).selectOption("dark");
  await layer(page).selectOption("1");
  const scale = page.getByLabel("Drawing scale");
  await scale.selectOption("64");
  await page.setViewportSize({ width: 1280, height: 900 });
  for (const backend of backends) {
    const view = area(page, sonsei, backend);
    await expect
      .poll(() =>
        view.locator(".view-mount").evaluate((node) => node.clientWidth),
      )
      .toBe(947);
    await measure(view, sonsei, backend, 64);
  }
  const reset = page.getByRole("button", { name: "Reset review" });
  for (let i = 0; i < 2; i++) {
    await reset.focus();
    await page.keyboard.press("Enter");
    await expect(reset).toBeFocused();
    await expect(mode(page)).toHaveValue("light");
    await expect(scale).toHaveValue("44");
    await expect(layer(page)).toHaveValue("0");
    for (const board of boards)
      await expect(status(page, board)).toHaveText(
        "Selected: none · 0 activations",
      );
  }
  const thumb = key(area(page, sonsei, "SVG"), "k56");
  await thumb.focus();
  await page.keyboard.press("Space");
  await expect(status(page, sonsei)).toHaveText(
    "Selected: 1056 (k56) · 1 activation · SVG / keyboard / k56",
  );
  expect(failures).toEqual([]);
});

test("P3.5 retry restores a missing Sonsei map without remounting other pairs", async ({
  page,
}) => {
  const map = url + "sonsei-keymap.json";
  await page.route(map, (route) => route.fulfill({ status: 404 }));
  await page.goto(url);
  await expect(page.locator("#sonsei").getByRole("alert")).toContainText(
    "Could not load sonsei-keymap.json (HTTP 404)",
  );
  await expect(layer(page)).toBeDisabled();
  await expect(page.locator("#source pre code")).toContainText(
    "createKeyboard",
  );
  await expect(page.getByRole("link", { name: "Topic index" })).toBeVisible();
  const esc = key(area(page, zoom65, "HTML"), "k0");
  await esc.focus();
  await page.keyboard.press("Enter");
  await expect(esc).toHaveAttribute("aria-pressed", "true");
  await mode(page).selectOption("dark");
  await page.unroute(map);
  await page.getByRole("button", { name: "Retry Sonsei" }).focus();
  await page.keyboard.press("Enter");
  await expect(layer(page)).toHaveValue("0");
  await expect(layer(page)).toBeEnabled();
  await expect(page.locator("#sonsei").getByRole("alert")).toBeEmpty();
  const view = area(page, sonsei, "SVG");
  await expect(view).toBeFocused();
  await expect(view.getByRole("group")).toHaveCSS(
    "background-color",
    "rgb(21, 25, 31)",
  );
  await expect(esc).toHaveAttribute("aria-pressed", "true");
  await expect(status(page, zoom65)).toContainText("Esc (k0) · 1 activation");
});

test("P3.5 stages the original native data and notices but no vendor definitions", async ({
  request,
}) => {
  for (const [staged, fixture] of Object.entries({
    "zoom65.json": "zoom65/native-knob.json",
    "prophet.json": "prophet/native-wkl-reference.json",
    "sonsei.json": "sonsei/native-approximate.json",
    "sonsei-keymap.json": "sonsei/native-keymap-synthetic.json",
    "QMK-GPL-2.0.txt": "LICENSES/QMK-GPL-2.0.txt",
    "VIA-GPL-3.0.txt": "LICENSES/VIA-GPL-3.0.txt",
    "Bazecor-GPL-3.0.txt": "LICENSES/Bazecor-GPL-3.0.txt",
  })) {
    const response = await request.get(url + staged);
    expect(response.ok(), staged).toBe(true);
    const original = new URL(
      `../fixtures/keyboards/${fixture}`,
      import.meta.url,
    );
    expect(
      (await response.body()).equals(await readFile(original)),
      staged,
    ).toBe(true);
  }
  for (const name of [
    "via-v3.json",
    "qmk-keyboard.json",
    "source-geometry.ts",
    "reference.svg",
    "backup-shape-synthetic.json",
  ])
    expect((await request.get(url + name)).status(), name).toBe(404);
});
