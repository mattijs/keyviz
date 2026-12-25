import { expect, test } from "vitest";
import expectations from "../../docs/examples/expectations.json" with { type: "json" };
import layout from "../../docs/examples/layout.json" with { type: "json" };
import { poseMatrix } from "../../src/geometry/affine.js";
import { elementBounds } from "../../src/geometry/bounds.js";
import { outline } from "../../src/geometry/outlines.js";
import type { Point, Rect, Shape } from "../../src/model/types.js";
import { validateLayout } from "../../src/model/validate-layout.js";
import iso from "../fixtures/synthetic/f03/iso.native.json" with { type: "json" };
import stepped from "../fixtures/synthetic/f04/stepped.native.json" with { type: "json" };
import synthetic from "../fixtures/synthetic/expectations.json" with { type: "json" };

const rect = (x: number, y: number, w = 1, h = 1): Rect => ({ x, y, w, h });
const outlinePoints = (pairs: readonly (readonly number[])[]) =>
  pairs.map(([x, y]) => ({ x: x!, y: y! }));

function fromLayout(input: unknown, id: string) {
  const parsed = validateLayout(input);
  if (!parsed.ok) throw new Error(JSON.stringify(parsed.diagnostics));
  return parsed.value.layouts[0]!.elements.find((item) => item.id === id)!;
}

function signedArea(points: readonly Point[]) {
  let twiceArea = 0;
  for (const [index, point] of points.entries()) {
    const next = points[(index + 1) % points.length]!;
    twiceArea += point.x * next.y - next.x * point.y;
  }
  return twiceArea / 2;
}

test("F03 ISO Enter has one clockwise, seam-free contour and known bounds", () => {
  const enter = fromLayout(iso, "enter");
  const contour = outline(enter.shape);
  expect(contour).toEqual({
    type: "polygon",
    points: outlinePoints(synthetic.f03.localContour),
  });
  if (contour.type !== "polygon") throw new Error("Expected a polygon");
  expect(signedArea(contour.points)).toBe(synthetic.f03.area);
  const { minX, minY, maxX, maxY } = elementBounds(
    contour,
    poseMatrix(enter.pose),
  );
  expect([minX, minY, maxX, maxY]).toEqual(synthetic.f03.contentBounds);
});

test("the separate walkthrough ISO union also matches its authored contour and area", () => {
  const key = fromLayout(layout, "k2");
  const contour = outline(key.shape);
  expect(contour).toEqual({
    type: "polygon",
    points: outlinePoints(expectations.geometry.k2LocalContour),
  });
  if (contour.type !== "polygon") throw new Error("Expected a polygon");
  expect(signedArea(contour.points)).toBe(expectations.geometry.k2Area);
});

test("F04 keeps the physical stepped-key width and its appearance hints", () => {
  const caps = fromLayout(stepped, "caps");
  const before = structuredClone(caps);
  const contour = outline(caps.shape);
  expect(contour).toEqual({
    type: "rect",
    w: synthetic.f04.entries[0]!.physicalWidth,
    h: 1,
  });
  expect(elementBounds(contour, poseMatrix(caps.pose))).toEqual({
    minX: 0,
    minY: 0,
    maxX: 1.75,
    maxY: 1,
  });
  expect(caps.appearance).toEqual(synthetic.f04.entries[0]!.flags);
  expect(caps).toEqual(before);
});

test.each([
  [
    "containment and duplicate rectangles",
    [rect(-1.25, 0.5, 2, 1.5), rect(-1, 0.75), rect(-1.25, 0.5, 2, 1.5)],
    [
      [-1.25, 0.5],
      [0.75, 0.5],
      [0.75, 2],
      [-1.25, 2],
    ],
  ],
  [
    "a shared edge",
    [rect(-1, 0.5), rect(0, 0.5, 1.25, 1)],
    [
      [-1, 0.5],
      [1.25, 0.5],
      [1.25, 1.5],
      [-1, 1.5],
    ],
  ],
  [
    "three partial overlaps",
    [rect(0, 0, 2, 1), rect(1, 0, 2, 2), rect(2, 1, 2, 1)],
    [
      [0, 0],
      [3, 0],
      [3, 1],
      [4, 1],
      [4, 2],
      [1, 2],
      [1, 1],
      [0, 1],
    ],
  ],
])(
  "canonicalizes %s regardless of rectangle order",
  (_label, rects, points) => {
    const expected = { type: "polygon", points: outlinePoints(points) };
    expect(outline({ type: "rect-union", rects })).toEqual(expected);
    expect(
      outline({ type: "rect-union", rects: [...rects].reverse() }),
    ).toEqual(expected);
  },
);

test("32 edge-connected rectangles retain every corner of an exact staircase", () => {
  const rects = Array.from({ length: 32 }, (_, index) =>
    rect(index * 0.5, index * 0.25, 0.5, 1),
  );
  const contour = outline({ type: "rect-union", rects });
  if (contour.type !== "polygon") throw new Error("Expected a polygon");
  expect(contour.points).toHaveLength(128);
  expect(contour.points.slice(0, 4)).toEqual([
    { x: 0, y: 0 },
    { x: 0.5, y: 0 },
    { x: 0.5, y: 0.25 },
    { x: 1, y: 0.25 },
  ]);
  expect(signedArea(contour.points)).toBe(16);
  expect(elementBounds(contour, poseMatrix({ x: 0, y: 0 }))).toEqual({
    minX: 0,
    minY: 0,
    maxX: 16,
    maxY: 8.75,
  });
});

test("a representable slit is preserved even below Number.EPSILON", () => {
  const slit = Number.EPSILON / 4;
  const contour = outline({
    type: "rect-union",
    rects: [rect(-1, 0, 2, 1), rect(-1, 1), rect(slit, 1)],
  });
  expect(contour).toEqual({
    type: "polygon",
    points: outlinePoints([
      [-1, 0],
      [1, 0],
      [1, 2],
      [slit, 2],
      [slit, 1],
      [0, 1],
      [0, 2],
      [-1, 2],
    ]),
  });
});

test.each([
  ["a corner contact", [rect(0, 0), rect(1, 1)]],
  ["disconnected rectangles", [rect(-1.25, 0), rect(1.25, 0)]],
  [
    "a four-strip ring",
    [rect(0, 0, 3, 1), rect(0, 2, 3, 1), rect(0, 1), rect(2, 1)],
  ],
  ["a collapsed edge", [rect(1, 0, Number.EPSILON / 4)]],
  ["a nonfinite destination", [rect(0, 0, Infinity)]],
])("refuses to create a contour for %s", (_label, rects) => {
  expect(() => outline({ type: "rect-union", rects })).toThrow(RangeError);
});

test("polygons remove collinear vertices and normalize winding without changing the source", () => {
  const input = outlinePoints([
    [2, 2],
    [2, 0],
    [1, 0],
    [0, 0],
    [0, 2],
    [1, 1],
  ]);
  const before = structuredClone(input);
  const expected = {
    type: "polygon",
    points: outlinePoints([
      [0, 0],
      [2, 0],
      [2, 2],
      [1, 1],
      [0, 2],
    ]),
  };
  expect(outline({ type: "polygon", points: input })).toEqual(expected);
  expect(outline({ type: "polygon", points: [...input].reverse() })).toEqual(
    expected,
  );
  expect(input).toEqual(before);
});

test("polygon winding remains reliable when the signed area would underflow", () => {
  const points = outlinePoints([
    [0, 2e-200],
    [2e-200, 3e-200],
    [1e-200, 1e-200],
    [0, 0],
  ]);
  expect(outline({ type: "polygon", points })).toEqual({
    type: "polygon",
    points: [...points].reverse(),
  });
});

test("rotated polygon bounds use its vertices and circle bounds use its radius", () => {
  const pose = poseMatrix({ x: -8, y: -7, angle: 45 });
  const triangle = outline({
    type: "polygon",
    points: [
      { x: 0, y: 0 },
      { x: 2, y: 0 },
      { x: 0, y: 2 },
    ],
  });
  const bounds = elementBounds(triangle, pose);
  expect(bounds.minX).toBeCloseTo(-8 - Math.SQRT2, 12);
  expect(bounds.minY).toBe(-7);
  expect(bounds.maxX).toBeCloseTo(-8 + Math.SQRT2, 12);
  expect(bounds.maxY).toBeCloseTo(-7 + Math.SQRT2, 12);

  const circle: Shape = {
    type: "circle",
    center: { x: 1, y: 1 },
    radius: 0.75,
  };
  const contour = outline(circle);
  expect(contour).toEqual(circle);
  const round = elementBounds(contour, pose);
  expect(round.minX).toBeCloseTo(-8.75, 12);
  expect(round.maxX).toBeCloseTo(-7.25, 12);
  expect(round.minY).toBeCloseTo(-7 + Math.SQRT2 - 0.75, 12);
  expect(round.maxY).toBeCloseTo(-7 + Math.SQRT2 + 0.75, 12);
});
