import type { Appearance, KeyOverride } from "../appearance/appearance.js";
import { isRole } from "../appearance/theme.js";
import type { Color, Metrics, Palette } from "../appearance/theme.js";
import { elementBounds } from "../geometry/bounds.js";
import type { Outline } from "../geometry/outlines.js";
import type { DeepReadonly } from "../model/immutable.js";
import type { Element, Rect } from "../model/types.js";

export interface Paint {
  readonly fill: Color;
  readonly stroke: Color;
  readonly text: Color;
  readonly strokeWidth: number;
  readonly radius: number;
  readonly inset: number;
  readonly bevel: number;
  readonly focus: Color;
  readonly selected: Color;
}

export function localBox(outline: Outline): Rect {
  const { minX, minY, maxX, maxY } = elementBounds(outline, [1, 0, 0, 1, 0, 0]);
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}

export function resolvePaint(
  body: DeepReadonly<Element>,
  outline: Outline,
  palette: Palette,
  metrics: Metrics,
  style: Appearance["style"],
  override: KeyOverride | undefined,
): Paint {
  const hintedRole = body.appearance?.role;
  const role =
    override?.role ??
    (isRole(hintedRole)
      ? hintedRole
      : body.kind === "key"
        ? "alpha"
        : body.kind);
  const swatch = palette.roles[role];
  const nativeFill =
    override?.role === undefined ? body.appearance?.fill : undefined;
  const regular = outline.type !== "polygon";
  const { w, h } = outline.type === "rect" ? outline : localBox(outline);
  const width = outline.type === "circle" ? 2 * outline.radius : Math.min(w, h);
  const inset = regular ? Math.min(metrics.inset, width / 2) : 0;
  const remaining = width - 2 * inset;
  return {
    fill: override?.fill ?? nativeFill?.toUpperCase() ?? swatch.fill,
    stroke: palette.stroke,
    text: override?.text ?? swatch.text,
    strokeWidth: Math.min(metrics.strokeWidth, remaining / 2),
    radius: regular ? Math.min(metrics.radius, remaining / 2) : 0,
    inset,
    bevel:
      regular && style === "keycap"
        ? Math.min(metrics.bevel, remaining / 2)
        : 0,
    focus: palette.focus,
    selected: palette.selected,
  };
}

function luminance(color: Color): number {
  function linear(offset: number) {
    const channel = Number.parseInt(color.slice(offset, offset + 2), 16) / 255;
    return channel <= 0.04045
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;
  }
  return 0.2126 * linear(1) + 0.7152 * linear(3) + 0.0722 * linear(5);
}

export function hasLowContrast(text: Color, fill: Color): boolean {
  const a = luminance(text);
  const b = luminance(fill);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) < 4.5;
}
