import type { Diagnostic } from "../model/diagnostics.js";
import { orientation } from "../model/outlines.js";
import type { Point } from "../model/types.js";
import { applyPoint } from "./affine.js";
import type { Bounds } from "./bounds.js";
import { polygonPoints } from "./outlines.js";
import type { GeometryElement } from "./resolve.js";
import { distanceToSegment, polygonLocation } from "./shapes.js";

type Circle = { center: Point; radius: number };
type WorldShape = readonly Point[] | Circle;

function worldOutline(element: GeometryElement): WorldShape {
  const { outline, transform } = element;
  if (outline.type === "circle") {
    return {
      center: applyPoint(transform, outline.center),
      radius: outline.radius,
    };
  }
  return polygonPoints(outline).map((point) => applyPoint(transform, point));
}

function lineDistance(point: Point, from: Point, to: Point): number {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy);
  return Math.abs(
    (dx / length) * (point.y - from.y) - (dy / length) * (point.x - from.x),
  );
}

function properCrossing(
  a: Point,
  b: Point,
  c: Point,
  d: Point,
  tolerance: number,
): boolean {
  if (
    Math.max(a.x, b.x) < Math.min(c.x, d.x) ||
    Math.max(c.x, d.x) < Math.min(a.x, b.x) ||
    Math.max(a.y, b.y) < Math.min(c.y, d.y) ||
    Math.max(c.y, d.y) < Math.min(a.y, b.y)
  )
    return false;
  if (
    orientation(a, b, c) * orientation(a, b, d) >= 0 ||
    orientation(c, d, a) * orientation(c, d, b) >= 0
  )
    return false;
  return (
    tolerance === 0 ||
    (lineDistance(c, a, b) > tolerance &&
      lineDistance(d, a, b) > tolerance &&
      lineDistance(a, c, d) > tolerance &&
      lineDistance(b, c, d) > tolerance)
  );
}

function slicePolygon(
  points: readonly Point[],
  low: number,
  high: number,
): number[] {
  const xs: number[] = [];
  for (const [index, a] of points.entries()) {
    const b = points[(index + 1) % points.length]!;
    if (Math.min(a.y, b.y) > low || Math.max(a.y, b.y) < high) continue;
    // Sample the middle of the open band without rounding its y coordinate
    // onto an endpoint when low and high are adjacent floating-point values.
    const ratio = ((low - a.y) / (b.y - a.y) + (high - a.y) / (b.y - a.y)) / 2;
    xs.push(a.x + (b.x - a.x) * ratio);
  }
  return xs.sort((a, b) => a - b);
}

function polygonsOverlap(
  left: readonly Point[],
  right: readonly Point[],
  tolerance: number,
): boolean {
  for (const [i, a] of left.entries()) {
    const b = left[(i + 1) % left.length]!;
    for (const [j, c] of right.entries()) {
      const d = right[(j + 1) % right.length]!;
      if (properCrossing(a, b, c, d, tolerance)) return true;
    }
  }
  // With no proper crossings, the horizontal intervals cannot change order
  // between vertex heights. Sampling those bands also handles coincident
  // outlines, containment, and intersections whose edges meet at vertices.
  const heights = [...new Set([...left, ...right].map(({ y }) => y))].sort(
    (a, b) => a - b,
  );
  for (let level = 1; level < heights.length; level++) {
    const low = heights[level - 1]!;
    const high = heights[level]!;
    if (high - low <= tolerance) continue;
    const a = slicePolygon(left, low, high);
    const b = slicePolygon(right, low, high);
    let i = 0;
    let j = 0;
    while (i < a.length && j < b.length) {
      const endA = a[i + 1]!;
      const endB = b[j + 1]!;
      if (Math.min(endA, endB) - Math.max(a[i]!, b[j]!) > tolerance)
        return true;
      if (endA <= endB) i += 2;
      else j += 2;
    }
  }
  return false;
}

function circleOverlapsPolygon(
  circle: Circle,
  points: readonly Point[],
  tolerance: number,
): boolean {
  if (polygonLocation(points, circle.center) !== "outside") return true;
  return points.some(
    (point, index) =>
      circle.radius -
        distanceToSegment(
          circle.center,
          point,
          points[(index + 1) % points.length]!,
        ) >
      tolerance,
  );
}

function intersects(
  left: WorldShape,
  right: WorldShape,
  tolerance: number,
): boolean {
  if ("center" in left) {
    if ("center" in right) {
      const distance = Math.hypot(
        left.center.x - right.center.x,
        left.center.y - right.center.y,
      );
      return left.radius + right.radius - distance > tolerance;
    }
    return circleOverlapsPolygon(left, right, tolerance);
  }
  if ("center" in right) return circleOverlapsPolygon(right, left, tolerance);
  return polygonsOverlap(left, right, tolerance);
}

/** Test positive-area visibility through an axis-aligned world-space clip. */
export function outlineMeetsBounds(
  element: GeometryElement,
  clip: Bounds,
): boolean {
  const { minX, minY, maxX, maxY } = element.worldBounds;
  if (
    Math.min(maxX, clip.maxX) <= Math.max(minX, clip.minX) ||
    Math.min(maxY, clip.maxY) <= Math.max(minY, clip.minY)
  )
    return false;
  if (
    clip.minX <= minX &&
    clip.minY <= minY &&
    clip.maxX >= maxX &&
    clip.maxY >= maxY
  )
    return true;
  if (
    element.outline.type === "rect" &&
    element.transform[1] === 0 &&
    element.transform[2] === 0
  )
    return true;
  const shape = worldOutline(element);
  if ("center" in shape) {
    const { center, radius } = shape;
    const x = Math.max(clip.minX, Math.min(clip.maxX, center.x));
    const y = Math.max(clip.minY, Math.min(clip.maxY, center.y));
    return Math.hypot(x - center.x, y - center.y) < radius;
  }
  return polygonsOverlap(
    shape,
    [
      { x: clip.minX, y: clip.minY },
      { x: clip.maxX, y: clip.minY },
      { x: clip.maxX, y: clip.maxY },
      { x: clip.minX, y: clip.maxY },
    ],
    0,
  );
}

function rotationTolerance(element: GeometryElement): number {
  const [, b, c, , e, f] = element.transform;
  if (b === 0 && c === 0) return 0;
  const { minX, minY, maxX, maxY } = element.worldBounds;
  return (
    4 *
    Number.EPSILON *
    Math.max(
      Math.abs(minX),
      Math.abs(minY),
      Math.abs(maxX),
      Math.abs(maxY),
      Math.abs(e),
      Math.abs(f),
    )
  );
}

/** Warn about positive-area intersections of active interactive elements. */
export function overlapDiagnostics(
  elements: readonly GeometryElement[],
): Diagnostic[] {
  const colliders = elements
    .map((element, index) => ({
      element,
      index,
      tolerance: rotationTolerance(element),
    }))
    .filter(({ element }) => element.interactive)
    .sort((a, b) => a.element.worldBounds.minX - b.element.worldBounds.minX);
  const outlines = new Map<number, WorldShape>();
  function getWorldOutline(element: GeometryElement, index: number) {
    const cached = outlines.get(index);
    if (cached) return cached;
    const resolved = worldOutline(element);
    outlines.set(index, resolved);
    return resolved;
  }

  const overlaps: Array<[number, number]> = [];
  // Limit output on layouts with many intersecting keys, as for validation diagnostics.
  const maxWarnings = 100;
  for (let i = 0; i < colliders.length && overlaps.length < maxWarnings; i++) {
    const left = colliders[i]!;
    const a = left.element.worldBounds;
    for (
      let j = i + 1;
      j < colliders.length && overlaps.length < maxWarnings;
      j++
    ) {
      const right = colliders[j]!;
      const b = right.element.worldBounds;
      if (b.minX >= a.maxX) break;
      const tolerance = Math.max(left.tolerance, right.tolerance);
      if (
        Math.min(a.maxX, b.maxX) - b.minX <= tolerance ||
        Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY) <= tolerance
      )
        continue;
      if (
        intersects(
          getWorldOutline(left.element, left.index),
          getWorldOutline(right.element, right.index),
          tolerance,
        )
      ) {
        overlaps.push([
          Math.min(left.index, right.index),
          Math.max(left.index, right.index),
        ]);
      }
    }
  }
  return overlaps
    .sort(([a, b], [c, d]) => b - d || a - c)
    .map(([under, over]) => ({
      code: "OVERLAP",
      severity: "warning",
      elementId: elements[over]!.id,
      message: `Element ${JSON.stringify(elements[over]!.id)} overlaps ${JSON.stringify(elements[under]!.id)}.`,
    }));
}
