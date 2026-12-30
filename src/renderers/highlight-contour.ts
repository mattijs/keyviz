import { polygonPoints } from "../geometry/outlines.js";
import type { Outline } from "../geometry/outlines.js";
import type { Point } from "../model/types.js";

export function insetHighlightContour(
  outline: Exclude<Outline, { type: "circle" }>,
  inset: number,
): Point[] {
  const points = polygonPoints(outline);
  // Resolved points wind clockwise. Offset each edge inward, then intersect
  // adjacent offsets. The renderer still clips the marker to the physical body.
  const normals = points.map(({ x, y }, i) => {
    const next = points[(i + 1) % points.length]!;
    const dx = next.x - x;
    const dy = next.y - y;
    const length = Math.hypot(dx, dy);
    return { x: -dy / length, y: dx / length };
  });
  return points.map(({ x, y }, i) => {
    const a = normals[(i + points.length - 1) % points.length]!;
    const b = normals[i]!;
    const bisectorX = a.x + b.x;
    const bisectorY = a.y + b.y;
    const length = Math.hypot(bisectorX, bisectorY);
    if (!length) return { x: x + inset * b.x, y: y + inset * b.y };
    const shift = (2 * inset) / length;
    return {
      x: x + shift * (bisectorX / length),
      y: y + shift * (bisectorY / length),
    };
  });
}
