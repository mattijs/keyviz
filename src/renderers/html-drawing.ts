import type { Matrix } from "../geometry/affine.js";
import { elementBounds } from "../geometry/bounds.js";
import type { Point, Rect } from "../model/types.js";
import type { SceneElement } from "../scene/compile.js";

import type { DomKey, DomView } from "./dom-mount.js";
import { faceAppearance, focusBacking } from "./face-appearance.js";
import { insetHighlightContour } from "./highlight-contour.js";
import { createLegendMetrics, styleLegendText } from "./legend-metrics.js";

// Lay out in a larger CSS coordinate system to avoid subpixel layout
// quantization and tiny CSS font sizes before the board fit is applied.
const pixelsPerUnit = 100;
const identity: Matrix = [1, 0, 0, 1, 0, 0];
const px = (value: number) => `${value * pixelsPerUnit}px`;

function place(node: HTMLElement, { x, y, w, h }: Readonly<Rect>) {
  Object.assign(node.style, {
    left: px(x),
    top: px(y),
    width: px(w),
    height: px(h),
  });
}

function createPolygonEdges(
  document: Document,
  points: readonly Point[],
  origin: Point,
) {
  return points.map(({ x, y }, i) => {
    const end = points[(i + 1) % points.length]!;
    const dx = end.x - x;
    const dy = end.y - y;
    const edge = document.createElement("span");
    edge.className = "keyviz-html-polygon-edge";
    edge.style.left = px(x - origin.x);
    edge.style.top = px(y - origin.y);
    edge.style.setProperty("--keyviz-html-edge-length", px(Math.hypot(dx, dy)));
    edge.style.setProperty(
      "--keyviz-html-edge-angle",
      `${Math.atan2(dy, dx)}rad`,
    );
    return edge;
  });
}

function drawHtmlHighlight(
  control: HTMLElement,
  element: SceneElement,
  origin: Point,
) {
  control.querySelector('[data-part="highlight"]')?.remove();
  const { outline, highlightMarker: marker } = element;
  if (!marker) return;
  const document = control.ownerDocument;
  const mark = document.createElement("span");
  mark.className = "keyviz-html-highlight";
  mark.dataset.part = "highlight";
  mark.setAttribute("aria-hidden", "true");
  mark.style.setProperty("--keyviz-html-highlight", marker.stroke);
  const color = "var(--keyviz-html-highlight)";
  const [dash, gap] = marker.dash;
  const period = dash + gap;
  const half = marker.strokeWidth / 2;
  if (outline.type === "circle") {
    const radius = outline.radius - marker.inset;
    const turn = (length: number) => `${length / (2 * Math.PI * radius)}turn`;
    mark.style.backgroundImage = `repeating-conic-gradient(from 90deg, ${color} 0 ${turn(dash)}, transparent ${turn(dash)} ${turn(period)})`;
    mark.style.maskImage = `radial-gradient(circle closest-side, transparent ${px(radius - half)}, black ${px(radius - half)} ${px(radius + half)}, transparent ${px(radius + half)})`;
  } else {
    const points = insetHighlightContour(outline, marker.inset);
    // Carry the dash phase across vertices without making one node per dash.
    let phase = 0;
    for (const [index, { x, y }] of points.entries()) {
      const end = points[(index + 1) % points.length]!;
      const dx = end.x - x;
      const dy = end.y - y;
      const length = Math.hypot(dx, dy);
      const segment = document.createElement("span");
      place(segment, {
        x: x - origin.x,
        y: y - origin.y,
        w: length,
        h: marker.strokeWidth,
      });
      segment.style.transform = `rotate(${Math.atan2(dy, dx)}rad) translateY(${px(-half)})`;
      segment.style.backgroundImage = `repeating-linear-gradient(to right, ${color} ${px(-phase)} ${px(dash - phase)}, transparent ${px(dash - phase)} ${px(period - phase)})`;
      phase = (phase + length) % period;
      mark.append(segment);
    }
  }
  control.append(mark);
}

export interface HtmlKey extends DomKey {
  readonly slot: HTMLDivElement;
  readonly control: HTMLElement;
  readonly face: HTMLSpanElement;
  readonly ring: HTMLSpanElement;
  readonly ringBacking: HTMLSpanElement;
}

function drawHtmlKey(
  { slot, control, face, ring, ringBacking, element }: HtmlKey,
  legends: ReturnType<typeof createLegendMetrics>,
) {
  const { outline, paint } = element;
  const polygon = outline.type === "polygon";
  slot.classList.toggle("keyviz-html-polygon", polygon);
  const [a, b, c, d, tx, ty] = element.transform;
  slot.style.transform = `matrix(${a},${b},${c},${d},${tx * pixelsPerUnit},${ty * pixelsPerUnit})`;

  // The scene transform belongs to the local origin, not the shape's box.
  const { minX, minY, maxX, maxY } = elementBounds(outline, identity);
  const w = maxX - minX;
  const h = maxY - minY;
  const bounds = { x: minX, y: minY, w, h };
  place(control, bounds);
  place(ring, bounds);
  place(ringBacking, bounds);
  control.style.clipPath =
    outline.type === "circle"
      ? "circle(50%)"
      : polygon
        ? `polygon(${outline.points.map(({ x, y }) => `${((x - minX) / w) * 100}% ${((y - minY) / h) * 100}%`).join(",")})`
        : "none";

  const inset = polygon ? 0 : paint.inset;
  place(face, { x: inset, y: inset, w: w - 2 * inset, h: h - 2 * inset });
  face.style.borderRadius =
    outline.type === "circle" ? "50%" : px(paint.radius);
  ring.style.borderRadius = ringBacking.style.borderRadius =
    outline.type === "circle" ? "50%" : "";
  const { edgeColor, edgeWidth } = faceAppearance(
    element,
    Math.max(0, Math.min(w, h) - 2 * inset),
  );
  face.toggleAttribute("data-selected", element.selected);
  face.style.setProperty("--keyviz-html-fill", paint.fill);
  face.style.setProperty("--keyviz-html-stroke", edgeColor);
  face.style.setProperty("--keyviz-html-stroke-width", px(edgeWidth));
  ring.style.setProperty("--keyviz-html-focus", paint.focus);
  ringBacking.style.setProperty(
    "--keyviz-html-focus",
    focusBacking(paint.focus),
  );

  const edges = polygon
    ? createPolygonEdges(face.ownerDocument, outline.points, bounds)
    : [];
  ring.replaceChildren(...edges.map((edge) => edge.cloneNode()));
  ringBacking.replaceChildren(...edges.map((edge) => edge.cloneNode()));
  face.replaceChildren(
    ...edges,
    ...element.legends.map((legend) => {
      const line = face.ownerDocument.createElement("span");
      const { x, y, w, h } = legend.box;
      line.className = "keyviz-html-legend";
      line.dataset.part = "legend";
      place(line, { x: x - minX - inset, y: y - minY - inset, w, h });
      const text = face.ownerDocument.createElement("span");
      const anchor =
        legend.align === "left" ? 0 : legend.align === "right" ? 100 : 50;
      const { scale } = legends.fit(legend);
      styleLegendText(text);
      text.style.left = `${anchor}%`;
      text.style.transform = `scale(${scale * pixelsPerUnit}) translate(${-anchor}%, -50%)`;
      text.style.color = legend.color;
      text.textContent = legend.text;
      line.append(text);
      return line;
    }),
  );
  drawHtmlHighlight(control, element, bounds);
}

export function createHtmlView(document: Document): DomView<HtmlKey> {
  const root = document.createElement("div");
  root.className = "keyviz-html";
  const board = document.createElement("div");
  board.className = "keyviz-html-board";
  root.append(board);
  const legends = createLegendMetrics(document);
  return {
    root,
    board,
    createKey(element, active) {
      const slot = document.createElement("div");
      slot.className = "keyviz-html-slot";
      const control = active
        ? document.createElement("button")
        : document.createElement("div");
      if (control instanceof document.defaultView!.HTMLButtonElement)
        control.type = "button";
      control.className = "keyviz-html-key";
      const face = document.createElement("span");
      face.className = "keyviz-html-face";
      face.setAttribute("aria-hidden", "true");
      control.append(face);
      const ring = document.createElement("span");
      ring.className = "keyviz-html-focus";
      ring.dataset.part = "focus";
      ring.setAttribute("aria-hidden", "true");
      const ringBacking = ring.cloneNode() as HTMLSpanElement;
      ringBacking.dataset.part = "focus-backing";
      // Keep the ring behind the face so it cannot cover the selected edge.
      slot.append(ringBacking, ring, control);
      return { slot, control, face, ring, ringBacking, element };
    },
    drawScene: legends.measure,
    drawKey(node) {
      drawHtmlKey(node, legends);
    },
    setFocus({ ring, ringBacking, element }, focused) {
      ring.style.visibility = ringBacking.style.visibility =
        focused || element.focused ? "visible" : "hidden";
    },
    drawViewport(projection, viewport) {
      const clip = viewport.crop && projection?.clip;
      board.style.clipPath = clip
        ? `polygon(${px(clip.minX)} ${px(clip.minY)}, ${px(clip.maxX)} ${px(clip.minY)}, ${px(clip.maxX)} ${px(clip.maxY)}, ${px(clip.minX)} ${px(clip.maxY)})`
        : "";
      if (!projection) return;
      const [a, b, c, d, x, y] = projection.matrix;
      board.style.transform = `matrix(${a / pixelsPerUnit},${b / pixelsPerUnit},${c / pixelsPerUnit},${d / pixelsPerUnit},${x},${y})`;
      board.style.setProperty(
        "--keyviz-html-focus-width",
        `${(2 * pixelsPerUnit) / a}px`,
      );
    },
  };
}
