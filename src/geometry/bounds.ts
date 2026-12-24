import { applyPoint } from "./affine.js";
import type { Matrix } from "./affine.js";
import type { Outline } from "./outlines.js";

export interface Bounds {
  readonly minX: number;
  readonly minY: number;
  readonly maxX: number;
  readonly maxY: number;
}

/** Bound a physical outline in world space using a rigid pose transform. */
export function elementBounds(outline: Outline, transform: Matrix): Bounds {
  if (outline.type === "circle") {
    const { x, y } = applyPoint(transform, outline.center);
    const { radius } = outline;
    return {
      minX: x - radius,
      minY: y - radius,
      maxX: x + radius,
      maxY: y + radius,
    };
  }

  const points =
    outline.type === "polygon"
      ? outline.points
      : [
          { x: 0, y: 0 },
          { x: outline.w, y: 0 },
          { x: outline.w, y: outline.h },
          { x: 0, y: outline.h },
        ];
  const first = applyPoint(transform, points[0]!);
  let { x: minX, y: minY } = first;
  let { x: maxX, y: maxY } = first;
  for (let index = 1; index < points.length; index++) {
    const { x, y } = applyPoint(transform, points[index]!);
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  }
  return { minX, minY, maxX, maxY };
}
