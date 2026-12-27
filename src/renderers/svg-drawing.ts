import type { Outline } from "../geometry/outlines.js";
import type { Rect } from "../model/types.js";
import type { SceneElement } from "../scene/compile.js";

const namespace = "http://www.w3.org/2000/svg";

export function svgNode<K extends keyof SVGElementTagNameMap>(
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

export interface SvgKey {
  readonly group: SVGGElement;
  readonly clipPrefix: string;
  element: SceneElement;
  focusRing?: SVGGeometryElement;
}

export function setSvgFocus(node: SvgKey, focused: boolean) {
  node.focusRing?.setAttribute(
    "visibility",
    focused || node.element.focused ? "visible" : "hidden",
  );
}

export function drawSvgElement(
  node: SvgKey,
  element: SceneElement,
  interactive: boolean,
  ready: boolean,
  focused: boolean,
) {
  const { group, clipPrefix } = node;
  const document = group.ownerDocument;
  const { outline, paint } = element;
  node.element = element;
  group.setAttribute("transform", `matrix(${element.transform.join(" ")})`);
  const active = interactive && element.interactive;
  if (active) {
    group.removeAttribute("aria-hidden");
    group.setAttribute("role", "button");
    group.setAttribute("tabindex", ready ? "0" : "-1");
    group.setAttribute("aria-label", element.accessibleName);
    group.setAttribute("aria-pressed", String(element.selected));
    if (element.highlightLabels.length)
      group.setAttribute(
        "aria-description",
        element.highlightLabels.join(", "),
      );
    else group.removeAttribute("aria-description");
  } else {
    for (const attribute of [
      "role",
      "tabindex",
      "aria-label",
      "aria-pressed",
      "aria-description",
    ])
      group.removeAttribute(attribute);
    group.setAttribute("aria-hidden", "true");
  }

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
      const text = svgNode(document, "text", {
        x: x + offset,
        y: y + h / 2,
        "text-anchor": anchor,
        "dominant-baseline": legend.baseline,
        "font-size": legend.fontSize,
        "font-family": "system-ui, sans-serif",
        fill: legend.color,
        "clip-path": clip(
          defs,
          `${clipPrefix}-line-${index}`,
          rectangle(document, legend.box),
        ),
      });
      text.style.whiteSpace = "pre";
      text.textContent = legend.text;
      face.append(text);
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
  setSvgFocus(node, focused);
  group.append(ring);

  if (active) {
    const hit = shape(document, outline);
    hit.setAttribute("data-part", "hit");
    hit.setAttribute("aria-hidden", "true");
    hit.setAttribute("fill", "transparent");
    hit.setAttribute("pointer-events", "fill");
    group.append(hit);
  }
}
