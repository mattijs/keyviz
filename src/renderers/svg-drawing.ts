import type { Outline } from "../geometry/outlines.js";
import type { Rect } from "../model/types.js";
import type { DomKey, DomView } from "./dom-mount.js";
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
  focusRing?: SVGGeometryElement;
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

  const body = shape(document, outline, paint.inset, paint.radius);
  body.setAttribute("data-part", "body");
  body.setAttribute("aria-hidden", "true");
  body.setAttribute("pointer-events", "none");
  body.setAttribute("fill", paint.fill);
  body.setAttribute("stroke", element.selected ? paint.selected : paint.stroke);
  body.setAttribute(
    "stroke-width",
    String(
      element.selected ? Math.max(paint.strokeWidth, 0.04) : paint.strokeWidth,
    ),
  );
  group.replaceChildren(body);

  if (element.legends.length) {
    const defs = svgNode(document, "defs");
    const face = svgNode(document, "g", {
      "data-part": "legends",
      "aria-hidden": "true",
      "pointer-events": "none",
      "clip-path": clip(
        defs,
        `${clipPrefix}-face`,
        shape(document, outline, paint.inset, paint.radius),
      ),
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
    group.append(defs, face);
  }

  const ring = shape(document, outline);
  ring.setAttribute("data-part", "focus");
  ring.setAttribute("aria-hidden", "true");
  ring.setAttribute("pointer-events", "none");
  ring.setAttribute("fill", "none");
  ring.setAttribute("stroke", paint.focus);
  ring.setAttribute("stroke-width", "2");
  ring.setAttribute("stroke-linejoin", "round");
  ring.setAttribute("vector-effect", "non-scaling-stroke");
  node.focusRing = ring;
  group.append(ring);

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
    width: "100%",
    height: "100%",
    preserveAspectRatio: "xMidYMid meet",
  });
  root.style.display = "block";
  root.style.overflow = "hidden";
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
    board: root,
    createKey(element, active) {
      const group = svgNode(document, "g", active ? { role: "button" } : {});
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
