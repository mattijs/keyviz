import type { Point } from "../model/types.js";
import { applyPoint } from "./affine.js";
import { polygonPoints } from "./outlines.js";
import type { Outline } from "./outlines.js";
import type { GeometryElement } from "./resolve.js";
import { distanceToSegment, polygonLocation } from "./shapes.js";

export function containsLocalPoint(
  outline: Outline,
  point: Readonly<Point>,
): boolean {
  const { x, y } = point;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
  switch (outline.type) {
    case "rect":
      return x >= 0 && x <= outline.w && y >= 0 && y <= outline.h;
    case "circle":
      return (
        Math.hypot(x - outline.center.x, y - outline.center.y) <= outline.radius
      );
    case "polygon":
      return polygonLocation(outline.points, point) !== "outside";
  }
}

function hitsTransformedBoundary(
  element: GeometryElement,
  world: Readonly<Point>,
  local: Readonly<Point>,
): boolean {
  const [, b, c, , e, f] = element.transform;
  if (b === 0 && c === 0 && e === 0 && f === 0) return false;
  // A point mapped to a world edge and back may land just outside the
  // local edge. Budget only affine round-off here, leaving local tests exact.
  const tolerance =
    4 *
    Number.EPSILON *
    Math.max(Math.abs(world.x), Math.abs(world.y), Math.abs(e), Math.abs(f));
  const outline = element.outline;
  if (outline.type === "circle") {
    const distance = Math.hypot(
      local.x - outline.center.x,
      local.y - outline.center.y,
    );
    return distance - outline.radius <= tolerance;
  }
  const points = polygonPoints(outline);
  const nearOutline = points.some(
    (point, index) =>
      distanceToSegment(local, point, points[(index + 1) % points.length]!) <=
      tolerance,
  );
  if (!nearOutline) return false;
  if (b !== 0 || c !== 0) return true;
  const placed = points.map((point) => applyPoint(element.transform, point));
  return polygonLocation(placed, world) !== "outside";
}

export function containsWorldPoint(
  element: GeometryElement,
  world: Readonly<Point>,
): boolean {
  const { minX, minY, maxX, maxY } = element.worldBounds;
  if (world.x < minX || world.x > maxX || world.y < minY || world.y > maxY)
    return false;
  const local = applyPoint(element.inverse, world);
  return (
    containsLocalPoint(element.outline, local) ||
    hitsTransformedBoundary(element, world, local)
  );
}

/** Pick the last interactive outline containing a finite board-space point. */
export function pickElement<T extends GeometryElement>(
  elements: readonly T[],
  world: Readonly<Point>,
): T | null {
  return pickElementWhere(elements, world, containsWorldPoint);
}

export function pickElementWhere<T extends GeometryElement>(
  elements: readonly T[],
  world: Readonly<Point>,
  matches: (element: T, point: Readonly<Point>) => boolean,
): T | null {
  if (!Number.isFinite(world.x) || !Number.isFinite(world.y)) return null;
  for (let index = elements.length - 1; index >= 0; index--) {
    const element = elements[index]!;
    if (element.interactive && matches(element, world)) return element;
  }
  return null;
}
