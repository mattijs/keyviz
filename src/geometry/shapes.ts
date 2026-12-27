import { orientation } from "../model/outlines.js";
import type { Point } from "../model/types.js";

/** Classify a point with a half-open horizontal ray and exact edge tests. */
export function polygonLocation(
  points: readonly Point[],
  point: Readonly<Point>,
): "inside" | "boundary" | "outside" {
  const { x, y } = point;
  let inside = false;
  for (const [index, a] of points.entries()) {
    const b = points[(index + 1) % points.length]!;
    const belowA = y > a.y;
    const belowB = y > b.y;
    if (belowA === belowB && y !== a.y && y !== b.y) continue;
    const turn = orientation(a, b, point);
    if (
      turn === 0 &&
      x >= Math.min(a.x, b.x) &&
      x <= Math.max(a.x, b.x) &&
      y >= Math.min(a.y, b.y) &&
      y <= Math.max(a.y, b.y)
    )
      return "boundary";
    if (belowA !== belowB && turn === Math.sign(b.y - a.y)) inside = !inside;
  }
  return inside ? "inside" : "outside";
}

export function distanceToSegment(
  point: Readonly<Point>,
  a: Point,
  b: Point,
): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = Math.hypot(dx, dy);
  if (length === 0) return Math.hypot(point.x - a.x, point.y - a.y);
  const unitX = dx / length;
  const unitY = dy / length;
  const x = point.x - a.x;
  const y = point.y - a.y;
  const along = Math.max(0, Math.min(length, x * unitX + y * unitY));
  return Math.hypot(x - along * unitX, y - along * unitY);
}
