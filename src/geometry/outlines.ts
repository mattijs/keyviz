import type { DeepReadonly } from "../model/immutable.js";
import { orientation, rectUnionContour } from "../model/outlines.js";
import type { Point, Shape } from "../model/types.js";

export type Outline = DeepReadonly<Exclude<Shape, { type: "rect-union" }>>;
type PolygonalOutline = Exclude<Outline, { type: "circle" }>;

export function polygonPoints(outline: PolygonalOutline): readonly Point[] {
  if (outline.type === "polygon") return outline.points;
  return [
    { x: 0, y: 0 },
    { x: outline.w, y: 0 },
    { x: outline.w, y: outline.h },
    { x: 0, y: outline.h },
  ];
}

function canonicalPolygon(points: readonly Point[]): Point[] {
  const corners = points.filter((point, index) => {
    const previous = points[(index + points.length - 1) % points.length]!;
    const next = points[(index + 1) % points.length]!;
    return orientation(previous, point, next) !== 0;
  });
  const count = corners.length;
  let start = 0;
  for (let index = 1; index < count; index++) {
    const { x, y } = corners[index]!;
    const first = corners[start]!;
    if (y < first.y || (y === first.y && x < first.x)) start = index;
  }

  // The top-leftmost corner is convex, so its turn determines winding even
  // when computing the signed area would lose precision.
  const turn = orientation(
    corners[(start + count - 1) % count]!,
    corners[start]!,
    corners[(start + 1) % count]!,
  );
  return Array.from({ length: count }, (_, index) => {
    const { x, y } = corners[(start + index * turn + count) % count]!;
    return { x, y };
  });
}

/** Resolve the physical outline of a validated shape in local coordinates. */
export function outline(shape: DeepReadonly<Shape>): Outline {
  switch (shape.type) {
    case "rect":
      return { type: "rect", w: shape.w, h: shape.h };
    case "circle":
      return {
        type: "circle",
        radius: shape.radius,
        center: { x: shape.center.x, y: shape.center.y },
      };
    case "polygon":
      return { type: "polygon", points: canonicalPolygon(shape.points) };
    case "rect-union": {
      const points = rectUnionContour(shape.rects);
      if (points === null)
        throw new RangeError(
          "Rectangle union must form one simple outline without holes.",
        );
      return { type: "polygon", points };
    }
  }
}
