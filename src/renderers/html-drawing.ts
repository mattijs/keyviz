import type { Matrix } from "../geometry/affine.js";
import { elementBounds } from "../geometry/bounds.js";
import type { Point, Rect } from "../model/types.js";
import type { DomKey, DomView } from "./dom-mount.js";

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

export interface HtmlKey extends DomKey {
  readonly slot: HTMLDivElement;
  readonly control: HTMLElement;
  readonly face: HTMLSpanElement;
  readonly ring: HTMLSpanElement;
}

function drawHtmlKey({ slot, control, face, ring, element }: HtmlKey) {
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
  ring.style.borderRadius = outline.type === "circle" ? "50%" : "";
  face.style.backgroundColor = paint.fill;
  face.style.setProperty(
    "--keyviz-html-stroke",
    element.selected ? paint.selected : paint.stroke,
  );
  face.style.setProperty(
    "--keyviz-html-stroke-width",
    px(
      element.selected ? Math.max(paint.strokeWidth, 0.04) : paint.strokeWidth,
    ),
  );
  ring.style.setProperty("--keyviz-html-focus", paint.focus);

  const edges = polygon
    ? createPolygonEdges(face.ownerDocument, outline.points, bounds)
    : [];
  ring.replaceChildren(...edges.map((edge) => edge.cloneNode()));
  face.replaceChildren(
    ...edges,
    ...element.legends.map((legend) => {
      const line = face.ownerDocument.createElement("span");
      const { x, y, w, h } = legend.box;
      line.className = "keyviz-html-legend";
      line.dataset.part = "legend";
      place(line, { x: x - minX - inset, y: y - minY - inset, w, h });
      line.style.fontSize = px(legend.fontSize);
      line.style.textAlign = legend.align;
      line.style.color = legend.color;
      line.textContent = legend.text;
      return line;
    }),
  );
}

export function createHtmlView(document: Document): DomView<HtmlKey> {
  const root = document.createElement("div");
  root.className = "keyviz-html";
  const board = document.createElement("div");
  board.className = "keyviz-html-board";
  root.append(board);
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
      slot.append(control, ring);
      return { slot, control, face, ring, element };
    },
    drawKey: drawHtmlKey,
    setFocus({ ring, element }, focused) {
      ring.style.visibility = focused || element.focused ? "visible" : "hidden";
    },
    fit(projection) {
      board.style.visibility = projection ? "" : "hidden";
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
