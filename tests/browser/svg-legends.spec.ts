import { expect, test, type Locator, type Page } from "@playwright/test";
import paired from "../../docs/examples/expectations.json" with { type: "json" };

const url = "http://127.0.0.1:4174/renderers/keyboard/";
const { minX, minY, maxX, maxY } = paired.geometry.bounds;
const em = 0.2; // Base flat legend size in keyboard units.
const angle = Math.PI / 12;
const cos = Math.cos(angle);
const sin = Math.sin(angle);
const bands = [
  ...paired.scene.k1Boxes.map(({ x, y, w, h }, i) => ({
    name: i === 0 ? "Q" : "Ctrl",
    x: -0.5 + x + w / 2,
    y: y + h / 2,
    w,
    h,
    angle: 0,
  })),
  {
    // Center of the authored Enter line box, rotated about (0.5, 0.5).
    name: "Enter",
    x: 0.5 + cos,
    y: 0.5 + sin,
    w: paired.scene.k2Box.w,
    h: paired.scene.k2Box.h,
    angle,
  },
  { name: "Vol", x: 4, y: 0.5, w: 0.75, h: 0.75, angle: 0 },
  { name: "Space", x: 0, y: 3, w: 0.9, h: 0.9, angle: 0 },
  { name: "Backspace", x: 1, y: 3, w: 0.9, h: 0.9, angle: 0 },
];

function occupiedRasterHeight(
  top: number,
  bottom: number,
  angle: number,
  scale: number,
  dpr: number,
) {
  if (bottom < top) return 0;
  // Project the square raster pixel onto local y: add one projected half
  // pixel at each end of the center-to-center span, in keyboard units.
  const pixelHeight =
    (Math.abs(Math.cos(angle)) + Math.abs(Math.sin(angle))) / (scale * dpr);
  return bottom - top + pixelHeight;
}

async function paintedBands(host: Locator) {
  const { width: cssWidth, height: cssHeight } = (await host.boundingBox())!;
  const visible = await host.screenshot();
  const hidden = await host.screenshot({
    style:
      '#svg-view text, #html-view [data-part="legend"] { visibility: hidden }',
  });
  // Compare the same painted glyphs with the line clip disabled. Keep the
  // face clips in place so unrelated contours don't change in the reference.
  const unclipped = await host.screenshot({
    style: `
      #svg-view [data-part="legends"] > g { clip-path: none !important }
      #html-view [data-part="legend"] { overflow: visible !important }
    `,
  });
  return host.evaluate(
    async (
      _,
      {
        visible,
        hidden,
        unclipped,
        bands,
        em,
        minX,
        minY,
        maxX,
        maxY,
        cssWidth,
        cssHeight,
      },
    ) => {
      // Read the actual browser screenshots, not SVG text bounds (which ignore clips).
      async function decode(base64: string) {
        const image = new Image();
        image.src = `data:image/png;base64,${base64}`;
        await image.decode();
        const canvas = document.createElement("canvas");
        const { width, height } = image;
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext("2d")!;
        context.drawImage(image, 0, 0);
        return context.getImageData(0, 0, width, height);
      }
      const [{ data, width, height }, { data: blank }, { data: reference }] =
        await Promise.all([decode(visible), decode(hidden), decode(unclipped)]);
      const scale = Math.min(
        cssWidth / (maxX - minX),
        cssHeight / (maxY - minY),
      );
      const dpr = window.devicePixelRatio;
      const cx = (minX + maxX) / 2;
      const cy = (minY + maxY) / 2;
      const ink = bands.map(({ name }) => ({
        name,
        top: Infinity,
        bottom: -Infinity,
        left: Infinity,
        right: -Infinity,
        referenceLeft: Infinity,
        referenceRight: -Infinity,
        center: false,
      }));
      // Ignore faint antialiasing; a changed pixel can be light or dark ink.
      const changed = (pixels: Uint8ClampedArray, i: number) =>
        [i, i + 1, i + 2].some((j) => Math.abs(pixels[j]! - blank[j]!) > 40);
      for (let row = 0; row < height; row++) {
        for (let col = 0; col < width; col++) {
          const i = 4 * (row * width + col);
          const painted = changed(data, i);
          const revealed = changed(reference, i);
          if (!(painted || revealed)) continue;
          const x = cx + (col + 0.5 - width / 2) / (scale * dpr);
          const y = cy + (row + 0.5 - height / 2) / (scale * dpr);
          for (const [j, band] of bands.entries()) {
            const dx = x - band.x;
            const dy = y - band.y;
            const u = dx * Math.cos(band.angle) + dy * Math.sin(band.angle);
            const v = dy * Math.cos(band.angle) - dx * Math.sin(band.angle);
            if (Math.abs(u) >= band.w / 2 + em || Math.abs(v) >= band.h / 2)
              continue;
            const line = ink[j]!;
            // For unrotated lines, keep horizontal edges in raster pixels
            // until subtraction. An exact one-pixel difference stays exact.
            const horizontal = band.angle === 0 ? col + 0.5 : u * scale * dpr;
            if (revealed) {
              line.referenceLeft = Math.min(line.referenceLeft, horizontal);
              line.referenceRight = Math.max(line.referenceRight, horizontal);
            }
            if (painted) {
              line.left = Math.min(line.left, horizontal);
              line.right = Math.max(line.right, horizontal);
              line.top = Math.min(line.top, v);
              line.bottom = Math.max(line.bottom, v);
              line.center ||= Math.abs(v) < em / 4;
            }
          }
        }
      }
      return {
        ink: ink.map(
          ({ left, right, referenceLeft, referenceRight, ...line }, i) => {
            const band = bands[i]!;
            const anchor =
              band.angle === 0 ? width / 2 + (band.x - cx) * scale * dpr : 0;
            return {
              ...line,
              angle: band.angle,
              leftLoss: (left - referenceLeft) / dpr,
              rightLoss: (referenceRight - right) / dpr,
              centerOffset: ((left + right) / 2 - anchor) / dpr,
            };
          },
        ),
        scale,
        dpr,
      };
    },
    {
      visible: visible.toString("base64"),
      hidden: hidden.toString("base64"),
      unclipped: unclipped.toString("base64"),
      bands,
      em,
      minX,
      minY,
      maxX,
      maxY,
      cssWidth,
      cssHeight,
    },
  );
}

async function expectAlignedBands(page: Page) {
  const svg = await paintedBands(page.locator("#svg-view"));
  const html = await paintedBands(page.locator("#html-view"));
  for (const [view, result] of [
    ["svg", svg],
    ["html", html],
  ] as const) {
    for (const {
      name,
      top,
      bottom,
      angle,
      center,
      leftLoss,
      rightLoss,
      centerOffset,
    } of result.ink) {
      const label = `${view} ${name}`;
      expect.soft(center, `${label} ink near the center`).toBe(true);
      expect.soft(top, `${label} ink above the center`).toBeLessThan(0);
      expect.soft(bottom, `${label} ink below the center`).toBeGreaterThan(0);
      expect
        .soft(
          occupiedRasterHeight(top, bottom, angle, result.scale, result.dpr),
          `${label} visible glyph height`,
        )
        .toBeGreaterThan(em / 2);
      if (name === "Ctrl" || name === "Backspace") {
        expect
          .soft(leftLoss, `${label} ink lost on the left (CSS px)`)
          .toBeLessThanOrEqual(1);
        expect
          .soft(rightLoss, `${label} ink lost on the right (CSS px)`)
          .toBeLessThanOrEqual(1);
        expect
          .soft(
            Math.abs(centerOffset),
            `${label} horizontal ink center (CSS px from anchor)`,
          )
          .toBeLessThanOrEqual(1.5);
      }
    }
  }
  for (const [index, line] of svg.ink.entries()) {
    const peer = html.ink[index]!;
    const svgCenter = ((line.top + line.bottom) / 2) * svg.scale;
    const htmlCenter = ((peer.top + peer.bottom) / 2) * html.scale;
    expect
      .soft(
        Math.abs(svgCenter - htmlCenter),
        `${line.name} vertical ink offset between views (CSS px)`,
      )
      .toBeLessThanOrEqual(1.5);
  }
}

test("occupiedRasterHeight includes the footprint of the outer pixels", () => {
  // Twelve occupied rows at the phone fit, with eleven center intervals.
  const scale = 210 / 3.8;
  const outerCenter = 5.5 / (scale * 2);
  expect(
    occupiedRasterHeight(-outerCenter, outerCenter, 0, scale, 2),
  ).toBeCloseTo((12 * 3.8) / 420, 12);
  expect(occupiedRasterHeight(0, 0, 0, 50, 1)).toBeCloseTo(0.02, 12);
  expect(occupiedRasterHeight(0, 0, -Math.PI / 4, 50, 2)).toBeCloseTo(
    Math.SQRT2 / 100,
    12,
  );
  expect(occupiedRasterHeight(Infinity, -Infinity, 0, 50, 2)).toBe(0);
});

for (const width of [1280, 375]) {
  test.describe(`${width}px`, () => {
    test.use({
      viewport: { width, height: 900 },
      deviceScaleFactor: width === 375 ? 2 : 1,
      hasTouch: width === 375,
    });

    test("Base Split legends fit and align on both rendered views", async ({
      page,
    }) => {
      await page.goto(url);
      await page.locator("#spacebar").selectOption("split");
      for (const mode of ["default", "geometricPrecision"]) {
        await test.step(mode, async () => {
          if (mode === "geometricPrecision")
            // Exercise the same host style that exposed earlier SVG font layout errors.
            await page.addStyleTag({
              content: "body { text-rendering: geometricPrecision }",
            });
          await expectAlignedBands(page);
        });
      }
    });

    test("Keycap Ctrl and Backspace stay fitted and aligned in light and dark", async ({
      page,
    }) => {
      await page.goto("http://127.0.0.1:4174/appearance/themes/");
      await page.locator("#style").selectOption("keycap");
      for (const mode of ["light", "dark"]) {
        await test.step(mode, async () => {
          await page.locator("#mode").selectOption(mode);
          await expectAlignedBands(page);
        });
      }
    });
  });
}
