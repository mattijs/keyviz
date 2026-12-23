import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { tools, withBrowser } from "./common.mjs";

const read = (file) => JSON.parse(readFileSync(file, "utf8"));
const fixtures = "tests/fixtures/synthetic";
const { f03, f06 } = read(`${fixtures}/expectations.json`);
const rotated = read(`${fixtures}/f06/split.native.json`).layouts[0].elements[0];
const iso = read(`${fixtures}/f03/iso.native.json`).layouts[0].elements[0];
const encoder = read("docs/examples/layout.json").layouts[0].elements.find(({ id }) => id === "encoder-0");
const paired = read("docs/examples/expectations.json").geometry;
const { pose: { x, y, angle, pivot }, shape: { w, h } } = rotated;
const corners = [[0, 0], [w, 0], [w, h], [0, h]];
const radians = angle * Math.PI / 180;
const worldCorners = corners.map(([u, v]) => {
  const dx = x + u - pivot.x;
  const dy = y + v - pivot.y;
  return [pivot.x + dx * Math.cos(radians) - dy * Math.sin(radians),
    pivot.y + dx * Math.sin(radians) + dy * Math.cos(radians)];
});

const expectedCorners = [[-2.25, -1.5], [-2.25, -0.5], [-3.25, -0.5], [-3.25, -1.5]];
function near(actual, expected, tolerance, name) {
  assert.equal(actual.length, expected.length, name);
  actual.forEach((value, i) => assert.ok(Math.abs(value - expected[i]) <= tolerance,
    `${name} [${i}] expected ${expected[i]}, got ${value}`));
}

const { transformKeyPolygon } = await import(`${tools}/geometry.js`);
const upstream = transformKeyPolygon({ x, y }, { u: w, h }, { ...pivot, a: angle }, { keySize: 1 });
near(worldCorners.flat(), expectedCorners.flat(), 1e-8, "owned rotation");
near(upstream.flatMap(({ x, y }) => [x, y]), expectedCorners.flat(), 1e-8, "Keymap Layout Tools rotation");
console.log("Rotated vertices agree with F06 and Keymap Layout Tools", expectedCorners);

const circle = { cx: encoder.pose.x + encoder.shape.center.x, cy: encoder.pose.y + encoder.shape.center.y, r: encoder.shape.radius };
const scene = [
  { id: rotated.id, label: "<b>&</b>", polygon: worldCorners, labelAt: f06.entries[0].center },
  { id: iso.id, label: "Enter", polygon: f03.localContour.map(([u, v]) => [u + iso.pose.x, v + iso.pose.y]), labelAt: [1, 0.5] },
  { id: encoder.id, label: "Vol", circle, labelAt: [circle.cx, circle.cy] },
];
const probes = [
  { world: f06.entries[0].center, id: rotated.id },
  ...f03.picks,
  ...paired.picks.slice(0, 2).map(({ point, one }) => ({ world: point, id: one })),
  { world: [-1, 0], id: null }, // Open gap between the F06 key and the added ISO key.
];
const expectedBounds = [f06.entries[0].bounds, f03.contentBounds, [3.5, 0, 4.5, 1]];
const frame = { x: -3.5, y: -1.75, width: 8.25, height: 4, scale: 64 };

await withBrowser(async (page) => {
  await page.setContent(`<!doctype html><meta charset="utf-8"><style>
    body { display:flex; gap:12px; }
    .board { position:relative; background:#eee; }
    button { position:absolute; border:0; background:#c9dfef; font:10px sans-serif; }
    button:focus-visible { background:#ffc89b; }
    svg [role="button"] { fill:#c9dfef; }
    svg [role="button"]:focus-visible { fill:#ffc89b; }
    text { fill:#191919; font:0.15px sans-serif; pointer-events:none; }
  </style>`);
  const marks = await page.evaluate(({ scene, probes, frame }) => {
    const svgNS = "http://www.w3.org/2000/svg";
    function svg(tag, attributes = {}) {
      const node = document.createElementNS(svgNS, tag);
      for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
      return node;
    }
    const vector = svg("svg", { viewBox: `${frame.x} ${frame.y} ${frame.width} ${frame.height}` });
    const html = document.createElement("div");
    const activations = [];
    globalThis.s02Activations = activations;
    for (const board of [vector, html]) {
      board.classList.add("board");
      board.style.width = `${frame.width * frame.scale}px`;
      board.style.height = `${frame.height * frame.scale}px`;
      document.body.append(board);
    }

    for (const key of scene) {
      const { id, label, polygon, circle, labelAt: [lx, ly] } = key;
      const group = svg("g", { role: "button", tabindex: "0", "aria-label": label });
      group.dataset.key = id;
      const shape = circle ? svg("circle", circle) : svg("polygon", { points: polygon.map((p) => p.join(",")).join(" ") });
      const text = svg("text", { x: lx, y: ly, "text-anchor": "middle", "dominant-baseline": "central" });
      text.textContent = label;
      group.append(shape, text);
      group.addEventListener("click", () => activations.push(["svg", id]));
      group.addEventListener("keydown", (event) => {
        if (!event.repeat && (event.key === "Enter" || event.key === " ")) {
          event.preventDefault();
          activations.push(["svg", id]);
        }
      });
      vector.append(group);

      const button = document.createElement("button");
      button.type = "button";
      button.dataset.key = id;
      button.textContent = label;
      const minX = circle ? circle.cx - circle.r : Math.min(...polygon.map(([x]) => x));
      const minY = circle ? circle.cy - circle.r : Math.min(...polygon.map(([, y]) => y));
      const width = circle ? 2 * circle.r : Math.max(...polygon.map(([x]) => x)) - minX;
      const height = circle ? 2 * circle.r : Math.max(...polygon.map(([, y]) => y)) - minY;
      Object.assign(button.style, {
        left: `${(minX - frame.x) * frame.scale}px`, top: `${(minY - frame.y) * frame.scale}px`,
        width: `${width * frame.scale}px`, height: `${height * frame.scale}px`,
        clipPath: circle ? "circle(50%)" : `polygon(${polygon.map(([x, y]) =>
          `${100 * (x - minX) / width}% ${100 * (y - minY) / height}%`).join(",")})`,
      });
      button.addEventListener("click", () => activations.push(["html", id]));
      html.append(button);
    }

    return [["svg", vector], ["html", html]].map(([renderer, board]) => {
      const { left, top } = board.getBoundingClientRect();
      const bounds = [...board.children].map((node) => {
        const rect = (renderer === "svg" ? node.firstElementChild : node).getBoundingClientRect();
        return [frame.x + (rect.left - left) / frame.scale, frame.y + (rect.top - top) / frame.scale,
          frame.x + (rect.right - left) / frame.scale, frame.y + (rect.bottom - top) / frame.scale];
      });
      const clicks = probes.map(({ world: [x, y] }) => [left + (x - frame.x) * frame.scale, top + (y - frame.y) * frame.scale]);
      const picks = clicks.map(([x, y]) => document.elementFromPoint(x, y)?.closest("[data-key]")?.dataset.key ?? null);
      return { renderer, bounds, picks, clicks };
    });
  }, { scene, probes, frame });

  assert.equal(await page.getByRole("button", { name: scene[0].label, exact: true }).count(), 2);
  assert.deepEqual(await page.locator('[data-key="l0"]').allTextContents(), [scene[0].label, scene[0].label]);
  assert.equal(await page.locator("[data-key] b").count(), 0);
  for (const { renderer, bounds, picks } of marks) {
    near(bounds.flat(), expectedBounds.flat(), 0.5 / frame.scale, renderer);
    assert.deepEqual(picks, probes.map(({ id }) => id), renderer);
    console.log(renderer, { bounds, picks });
  }

  const order = marks.flatMap(({ renderer }) => scene.map(({ id }) => [renderer, id]));
  for (const [, id] of order) {
    await page.keyboard.press("Tab");
    assert.equal(await page.evaluate(() => document.activeElement?.dataset.key), id);
    await page.keyboard.press("Enter");
    await page.keyboard.press("Space");
  }
  for (const { clicks } of marks) for (const [x, y] of clicks) await page.mouse.click(x, y);
  const clicks = marks.flatMap(({ renderer }) => probes.filter(({ id }) => id).map(({ id }) => [renderer, id]));
  assert.deepEqual(await page.evaluate(() => globalThis.s02Activations), [...order.flatMap((entry) => [entry, entry]), ...clicks]);
  console.log("Both backends pass literal text, Tab order, Enter/Space activation and physical pointer hits");
});
