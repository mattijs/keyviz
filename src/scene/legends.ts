import type { Color, Metrics } from "../appearance/theme.js";
import type { Outline } from "../geometry/outlines.js";
import type { DeepReadonly } from "../model/immutable.js";
import type { Anchor, Legend, Rect, Shape } from "../model/types.js";
import { localBox } from "./paint.js";
import type { Paint } from "./paint.js";

export interface ResolvedLegend {
  readonly text: string;
  readonly anchor: Anchor;
  readonly box: Readonly<Rect>;
  readonly color: Color;
  readonly align: "left" | "center" | "right";
  readonly baseline: "middle";
  readonly fontSize: number;
  readonly maxLines: number;
}

const anchors: Readonly<Record<Anchor, readonly [number, number]>> = {
  "top-left": [0, 0],
  "top-center": [1, 0],
  "top-right": [2, 0],
  "center-left": [0, 1],
  center: [1, 1],
  "center-right": [2, 1],
  "bottom-left": [0, 2],
  "bottom-center": [1, 2],
  "bottom-right": [2, 2],
  "front-left": [0, 3],
  "front-center": [1, 3],
  "front-right": [2, 3],
};
const alignments = ["left", "center", "right"] as const;

function pad(box: Readonly<Rect>, amount: number): Rect {
  const dx = Math.min(amount, box.w / 2);
  const dy = Math.min(amount, box.h / 2);
  return { x: box.x + dx, y: box.y + dy, w: box.w - 2 * dx, h: box.h - 2 * dy };
}

function legendRegion(
  shape: DeepReadonly<Shape>,
  outline: Outline,
  inset: number,
  padding: number,
): Rect {
  if (shape.type === "rect-union") return pad(shape.rects[0]!, padding);
  if (shape.type === "circle") {
    const half = (shape.radius - inset) / Math.SQRT2;
    return pad(
      {
        x: shape.center.x - half,
        y: shape.center.y - half,
        w: 2 * half,
        h: 2 * half,
      },
      padding,
    );
  }
  return pad(localBox(outline), inset + padding);
}

function anchorBox(
  region: Rect,
  column: number,
  row: number,
  front: number,
  loneCenter: boolean,
): Rect {
  const top = region.h - front;
  const width = region.w / 3;
  if (row === 3)
    return {
      x: region.x + column * width,
      y: region.y + top,
      w: width,
      h: front,
    };
  if (loneCenter && row === 1 && column === 1) return { ...region, h: top };
  const height = top / 3;
  return {
    x: region.x + column * width,
    y: region.y + row * height,
    w: width,
    h: height,
  };
}

export function resolveLegends(
  legends: readonly Readonly<Legend>[],
  shape: DeepReadonly<Shape>,
  outline: Outline,
  paint: Paint,
  metrics: Metrics,
  textOverride?: Color,
): ResolvedLegend[] {
  if (!legends.length) return [];
  const slots = new Map<
    Anchor,
    Array<{ text: string; color: Color; fontSize: number }>
  >();
  for (const legend of legends) {
    const slot = slots.get(legend.anchor) ?? [];
    if (slot.length === 2) continue;
    const color = textOverride ?? legend.color?.toUpperCase() ?? paint.text;
    const fontSize = legend.size ?? metrics.fontSize;
    for (const text of legend.text.split(/\r\n?|\n/, 2 - slot.length))
      slot.push({ text, color, fontSize });
    slots.set(legend.anchor, slot);
  }

  const region = legendRegion(
    shape,
    outline,
    paint.inset,
    metrics.legendPadding,
  );
  const occupied = [...slots.keys()];
  const front = occupied.some((anchor) => anchors[anchor][1] === 3)
    ? region.h / 5
    : 0;
  const topAnchors = occupied.filter((anchor) => anchors[anchor][1] !== 3);
  const loneCenter = topAnchors.length === 1 && topAnchors[0] === "center";
  const resolved: ResolvedLegend[] = [];
  for (const [anchor, lines] of slots) {
    const [column, row] = anchors[anchor];
    const box = anchorBox(region, column, row, front, loneCenter);
    const common = {
      anchor,
      align: alignments[column]!,
      baseline: "middle",
      maxLines: 1,
    } as const;
    if (lines.length === 1) {
      resolved.push({ ...lines[0]!, ...common, box });
      continue;
    }
    // Work in relative sizes so large, finite native font sizes still yield
    // finite line boxes after clipping to the slot.
    const largest = Math.max(...lines.map(({ fontSize }) => fontSize));
    const total = lines.reduce((sum, line) => sum + line.fontSize / largest, 0);
    const block = Math.min(box.h, largest * (1.2 * total));
    let y = box.y + (box.h - block) / 2;
    for (const line of lines) {
      const h = block * (line.fontSize / largest / total);
      resolved.push({ ...line, ...common, box: { ...box, y, h } });
      y += h;
    }
  }
  return resolved;
}
