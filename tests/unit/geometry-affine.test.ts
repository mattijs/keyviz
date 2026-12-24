import { expect, test } from "vitest";
import {
  type Matrix,
  applyPoint,
  compose,
  invert,
  poseMatrix,
} from "../../src/geometry/affine.js";
import type { Point } from "../../src/model/types.js";

const tolerance = 1e-8;

function expectPoint(actual: Point, expected: Point, label?: string) {
  expect(Math.abs(actual.x - expected.x), label).toBeLessThanOrEqual(tolerance);
  expect(Math.abs(actual.y - expected.y), label).toBeLessThanOrEqual(tolerance);
}

test("the documented off-center 90° rotation and its inverse", () => {
  const matrix = poseMatrix({ x: 2, y: 1, angle: 90, pivot: { x: 1, y: 1 } });
  const inverse = invert(matrix)!;
  for (const [local, world] of [
    [
      { x: 0, y: 0 },
      { x: 1, y: 2 },
    ],
    [
      { x: 1, y: 0 },
      { x: 1, y: 3 },
    ],
  ] as const) {
    expectPoint(applyPoint(matrix, local), world);
    expectPoint(applyPoint(inverse, world), local);
  }
});

test("default angle and pivot retain the unrotated reference position", () => {
  const origin = { x: -3.25, y: 0.5 };
  const local = { x: 0.5, y: -0.75 };
  expectPoint(applyPoint(poseMatrix(origin), local), { x: -2.75, y: -0.25 });
  expectPoint(applyPoint(poseMatrix({ ...origin, angle: 360 }), local), {
    x: -2.75,
    y: -0.25,
  });
  expectPoint(applyPoint(poseMatrix({ ...origin, angle: -90 }), local), {
    x: -4,
    y: 0,
  });
});

test("large whole turns reduce before trigonometry", () => {
  const matrix = poseMatrix({
    x: -2.5,
    y: 1.25,
    pivot: { x: -1.5, y: 0.25 },
    angle: 360 * 2 ** 1000,
  });
  expectPoint(applyPoint(matrix, { x: 1, y: 1 }), { x: -1.5, y: 2.25 });
});

test("an arbitrary angle turns both axes around a fractional board-space pivot", () => {
  const matrix = poseMatrix({
    x: -2.5,
    y: 1.25,
    pivot: { x: -1.5, y: 0.25 },
    angle: 60,
  });
  // The unrotated point is two units directly below the pivot. A clockwise
  // 60° turn moves it sqrt(3) units left and one unit below the pivot.
  expectPoint(applyPoint(matrix, { x: 1, y: 1 }), {
    x: -1.5 - Math.sqrt(3),
    y: 1.25,
  });
});

test("composition applies the rightmost matrix first and handles nonrigid transforms", () => {
  const left: Matrix = [1, 2, -1, 3, 4, -3];
  const right: Matrix = [2, -1, 1, 1, -2, 5];
  const matrix = compose(left, right);
  expect(matrix).toEqual([3, 1, 0, 5, -3, 8]);
  expect(compose(right, left)).toEqual([4, 1, 1, 4, 3, -2]);
  expectPoint(applyPoint(matrix, { x: -2, y: 5 }), { x: -9, y: 31 });
  expectPoint(applyPoint(invert(matrix)!, { x: -9, y: 31 }), { x: -2, y: 5 });
});

test("inversion rejects singular matrices and nonfinite coefficients", () => {
  expect(invert([1, 2, 2, 4, 3, 5])).toBeNull();
  expect(invert([0, 0, 0, 0, 3, 5])).toBeNull();
  expect(invert([1, 0, 0, 1, Infinity, 0])).toBeNull();
});

test("seeded poses round trip fractional points near the coordinate limit", () => {
  let seed = 0xfeacea7;
  function sample() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  }
  const coordinate = () => (sample() - 0.5) * 20_000;
  for (let index = 0; index < 512; index++) {
    const origin = { x: coordinate(), y: coordinate() };
    const angles = [90 + 1e-9, -180 - 1e-9, coordinate()] as const;
    const angle = angles[index % 3]!;
    const pivot = { x: coordinate(), y: coordinate() };
    const pose =
      index % 2 === 0 ? { ...origin, angle, pivot } : { ...origin, angle };
    const matrix = poseMatrix(pose);
    const inverse = invert(matrix)!;
    const local = { x: coordinate(), y: coordinate() };
    const world = { x: coordinate(), y: coordinate() };
    expectPoint(
      applyPoint(inverse, applyPoint(matrix, local)),
      local,
      `local ${index}`,
    );
    expectPoint(
      applyPoint(matrix, applyPoint(inverse, world)),
      world,
      `world ${index}`,
    );
  }
});
