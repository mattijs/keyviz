import { expect, test, type Locator } from "@playwright/test";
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

async function paintedBands(host: Locator) {
  const visible = await host.screenshot({ scale: "css" });
  const hidden = await host.screenshot({
    scale: "css",
    style:
      '#svg-view text, #html-view [data-part="legend"] { visibility: hidden }',
  });
  return host.evaluate(
    async (_, { visible, hidden, bands, em, minX, minY, maxX, maxY }) => {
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
      const [{ data, width, height }, { data: blank }] = await Promise.all([
        decode(visible),
        decode(hidden),
      ]);
      const scale = Math.min(width / (maxX - minX), height / (maxY - minY));
      const cx = (minX + maxX) / 2;
      const cy = (minY + maxY) / 2;
      const ink = bands.map(({ name }) => ({
        name,
        top: Infinity,
        bottom: -Infinity,
        center: false,
      }));
      for (let row = 0; row < height; row++) {
        for (let col = 0; col < width; col++) {
          const i = 4 * (row * width + col);
          // Ignore faint antialiasing; a changed pixel can be light or dark ink.
          if (
            ![i, i + 1, i + 2].some((j) => Math.abs(data[j]! - blank[j]!) > 40)
          )
            continue;
          const x = cx + (col + 0.5 - width / 2) / scale;
          const y = cy + (row + 0.5 - height / 2) / scale;
          for (const [j, band] of bands.entries()) {
            const dx = x - band.x;
            const dy = y - band.y;
            const u = dx * Math.cos(band.angle) + dy * Math.sin(band.angle);
            const v = dy * Math.cos(band.angle) - dx * Math.sin(band.angle);
            if (Math.abs(u) >= band.w / 2 || Math.abs(v) >= band.h / 2)
              continue;
            const line = ink[j]!;
            line.top = Math.min(line.top, v);
            line.bottom = Math.max(line.bottom, v);
            line.center ||= Math.abs(v) < em / 4;
          }
        }
      }
      return ink;
    },
    {
      visible: visible.toString("base64"),
      hidden: hidden.toString("base64"),
      bands,
      em,
      minX,
      minY,
      maxX,
      maxY,
    },
  );
}

for (const width of [1280, 375]) {
  test.describe(`${width}px`, () => {
    test.use({
      viewport: { width, height: 900 },
      deviceScaleFactor: width === 375 ? 2 : 1,
      hasTouch: width === 375,
    });

    test("Base Split legends paint around their line centers", async ({
      page,
    }) => {
      await page.goto(url);
      await page.locator("#spacebar").selectOption("split");
      for (const mode of ["default", "geometricPrecision"]) {
        await test.step(mode, async () => {
          if (mode === "geometricPrecision")
            // An inherited, valid SVG rendering mode exposes subpixel font layout.
            await page.addStyleTag({
              content: "body { text-rendering: geometricPrecision }",
            });
          for (const view of ["svg", "html"]) {
            for (const { name, top, bottom, center } of await paintedBands(
              page.locator(`#${view}-view`),
            )) {
              const label = `${view} ${name}`;
              expect.soft(center, `${label} ink near the center`).toBe(true);
              expect.soft(top, `${label} ink above the center`).toBeLessThan(0);
              expect
                .soft(bottom, `${label} ink below the center`)
                .toBeGreaterThan(0);
              expect
                .soft(bottom - top, `${label} visible glyph height`)
                .toBeGreaterThan(em / 2);
            }
          }
        });
      }
    });
  });
}
