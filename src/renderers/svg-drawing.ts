import { elementBounds } from "../geometry/bounds.js";
import type { Outline } from "../geometry/outlines.js";
import type { Rect } from "../model/types.js";
import type { DomKey, DomView } from "./dom-mount.js";
import { faceAppearance, focusBacking } from "./face-appearance.js";
import { createLegendMetrics, styleLegendText } from "./legend-metrics.js";

const namespace = "http://www.w3.org/2000/svg";

function svgNode<K extends keyof SVGElementTagNameMap>(
  document: Document,
  tag: K,
  attributes: Record<string, string | number> = {},
): SVGElementTagNameMap[K] {
  const node = document.createElementNS(namespace, tag);
  for (const [name, value] of Object.entries(attributes))
    node.setAttribute(name, String(value));
  return node;
}

function rectangle(
  document: Document,
  { x, y, w, h }: Readonly<Rect>,
  radius = 0,
) {
  return svgNode(document, "rect", { x, y, width: w, height: h, rx: radius });
}

function shape(
  document: Document,
  outline: Outline,
  inset = 0,
  radius = 0,
): SVGGeometryElement {
  switch (outline.type) {
    case "rect":
      return rectangle(
        document,
        {
          x: inset,
          y: inset,
          w: outline.w - 2 * inset,
          h: outline.h - 2 * inset,
        },
        radius,
      );
    case "circle":
      return svgNode(document, "circle", {
        cx: outline.center.x,
        cy: outline.center.y,
        r: outline.radius - inset,
      });
    case "polygon":
      return svgNode(document, "path", {
        d:
          outline.points
            .map(({ x, y }, i) => `${i === 0 ? "M" : "L"}${x} ${y}`)
            .join(" ") + " Z",
      });
  }
}

function clip(defs: SVGDefsElement, id: string, geometry: SVGGeometryElement) {
  const clipPath = svgNode(defs.ownerDocument, "clipPath", {
    id,
    clipPathUnits: "userSpaceOnUse",
  });
  clipPath.append(geometry);
  defs.append(clipPath);
  return `url(#${id})`;
}

export interface SvgKey extends DomKey {
  readonly slot: SVGGElement;
  readonly control: SVGGElement;
  readonly clipPrefix: string;
  readonly active: boolean;
  focusRing?: SVGGElement;
}

function setSvgFocus(node: SvgKey, focused: boolean) {
  node.focusRing?.setAttribute(
    "visibility",
    focused || node.element.focused ? "visible" : "hidden",
  );
}

function drawSvgElement(
  node: SvgKey,
  legends: ReturnType<typeof createLegendMetrics>,
) {
  const { control: group, clipPrefix, element } = node;
  const document = group.ownerDocument;
  const { outline, paint } = element;
  group.setAttribute("transform", `matrix(${element.transform.join(" ")})`);

  const { minX, minY, maxX, maxY } = elementBounds(outline, [1, 0, 0, 1, 0, 0]);
  const span = Math.min(maxX - minX, maxY - minY);
  const { depth, edgeColor, edgeWidth } = faceAppearance(
    element,
    Math.max(0, span - 2 * paint.inset),
  );
  const faceShape = () => shape(document, outline, paint.inset, paint.radius);
  const defs = svgNode(document, "defs");
  const faceClip = clip(defs, `${clipPrefix}-face`, faceShape());
  const cap = svgNode(document, "g", {
    "aria-hidden": "true",
    "pointer-events": "none",
    "clip-path": faceClip,
  });
  if (depth > 0) {
    const base = faceShape();
    base.setAttribute("data-part", "base");
    base.setAttribute("fill", paint.stroke);
    cap.append(base);
  }
  const body = faceShape();
  body.setAttribute("data-part", "body");
  body.setAttribute("fill", paint.fill);
  if (depth > 0) body.style.transform = `translateY(${-depth}px)`;
  const edge = faceShape();
  edge.setAttribute("data-part", "edge");
  edge.toggleAttribute("data-selected", element.selected);
  edge.setAttribute("fill", "none");
  edge.setAttribute("stroke", edgeColor);
  edge.setAttribute("stroke-width", String(2 * edgeWidth));
  edge.setAttribute("stroke-linejoin", "round");
  cap.append(body, edge);
  group.replaceChildren(defs, cap);

  if (element.legends.length) {
    const face = svgNode(document, "g", {
      "data-part": "legends",
      "aria-hidden": "true",
      "pointer-events": "none",
      "clip-path": faceClip,
    });
    for (const [index, legend] of element.legends.entries()) {
      const { x, y, w, h } = legend.box;
      const [offset, anchor] =
        legend.align === "left"
          ? [0, "start"]
          : legend.align === "right"
            ? [w, "end"]
            : [w / 2, "middle"];
      const line = svgNode(document, "g", {
        "clip-path": clip(
          defs,
          `${clipPrefix}-line-${index}`,
          rectangle(document, legend.box),
        ),
      });
      const { scale, baseline } = legends.fit(legend);
      const text = svgNode(document, "text", {
        // Only the glyphs are scaled; the line and face clips stay in key units.
        transform: `translate(${x + offset} ${y + h / 2}) scale(${scale})`,
        y: baseline,
        "text-anchor": anchor,
        "dominant-baseline": "alphabetic",
        // Keep glyph advances independent of viewport-level font hinting.
        "text-rendering": "geometricPrecision",
        fill: legend.color,
      });
      styleLegendText(text);
      text.textContent = legend.text;
      line.append(text);
      face.append(line);
    }
    group.append(face);
  }

  const focus = svgNode(document, "g", {
    "aria-hidden": "true",
    "pointer-events": "none",
    fill: "none",
    "stroke-linejoin": "round",
  });
  for (const [part, color, width] of [
    ["focus-backing", focusBacking(paint.focus), "4"],
    ["focus", paint.focus, "2"],
  ] as const) {
    const ring = shape(document, outline);
    ring.setAttribute("data-part", part);
    ring.setAttribute("stroke", color);
    ring.setAttribute("stroke-width", width);
    ring.setAttribute("vector-effect", "non-scaling-stroke");
    focus.append(ring);
  }
  node.focusRing = focus;
  // Keep the ring behind the face so it cannot cover the selected edge.
  group.insertBefore(focus, cap);

  if (node.active) {
    const hit = shape(document, outline);
    hit.setAttribute("data-part", "hit");
    hit.setAttribute("aria-hidden", "true");
    hit.setAttribute("fill", "transparent");
    hit.setAttribute("pointer-events", "fill");
    group.append(hit);
  }
}

export function createSvgView(document: Document): DomView<SvgKey> {
  const root = svgNode(document, "svg", {
    class: "keyviz-svg",
    width: "100%",
    height: "100%",
    preserveAspectRatio: "xMidYMid meet",
  });
  root.style.display = "block";
  root.style.overflow = "hidden";
  const style = svgNode(document, "style");
  style.textContent = `@media (forced-colors: active) {
    svg.keyviz-svg { forced-color-adjust: none; background-color: Canvas !important }
    .keyviz-svg [data-part="base"] { display: none }
    .keyviz-svg [data-part="body"] { fill: ButtonFace; transform: none !important }
    .keyviz-svg [data-part="legends"] text { fill: ButtonText }
    .keyviz-svg [data-part="edge"] { stroke: ButtonText }
    .keyviz-svg [data-part="edge"][stroke-width="0"] { stroke-width: 0.04px }
    .keyviz-svg [data-part="edge"][data-selected] { stroke: Highlight }
    .keyviz-svg [data-part="focus-backing"] { stroke: Canvas }
    .keyviz-svg [data-part="focus"] { stroke: Highlight }
  }`;
  const board = svgNode(document, "g");
  root.append(style, board);
  // SVG fragment references share document IDs, even for detached views.
  const prefix =
    "keyviz-" +
    Array.from(
      document.defaultView!.crypto.getRandomValues(new Uint32Array(4)),
      (word) => word.toString(16).padStart(8, "0"),
    ).join("");
  const legends = createLegendMetrics(document);
  let serial = 0;
  return {
    root,
    board,
    createKey(element, active) {
      const group = svgNode(document, "g", active ? { role: "button" } : {});
      if (active) group.style.outline = "none";
      return {
        slot: group,
        control: group,
        element,
        active,
        clipPrefix: `${prefix}-${++serial}`,
      };
    },
    drawKey(node) {
      drawSvgElement(node, legends);
    },
    setFocus: setSvgFocus,
    drawScene(scene) {
      legends.measure(scene);
      const { minX, minY, maxX, maxY } = scene.bounds;
      root.setAttribute(
        "viewBox",
        `${minX} ${minY} ${maxX - minX} ${maxY - minY}`,
      );
    },
  };
}
