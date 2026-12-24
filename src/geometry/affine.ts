import type { Point, Pose } from "../model/types.js";

/** An affine map in the order used by (ax + cy + e, bx + dy + f). */
export type Matrix = readonly [
  a: number,
  b: number,
  c: number,
  d: number,
  e: number,
  f: number,
];

/** Multiply two affine maps, applying the right map first. */
export function compose(left: Matrix, right: Matrix): Matrix {
  const [a, b, c, d, e, f] = left;
  const [g, h, i, j, k, l] = right;
  return [
    a * g + c * h,
    b * g + d * h,
    a * i + c * j,
    b * i + d * j,
    a * k + c * l + e,
    b * k + d * l + f,
  ];
}

export function applyPoint(matrix: Matrix, { x, y }: Readonly<Point>): Point {
  const [a, b, c, d, e, f] = matrix;
  return { x: a * x + c * y + e, y: b * x + d * y + f };
}

/** Return null if the determinant is zero or the inverse cannot be computed finitely. */
export function invert(matrix: Matrix): Matrix | null {
  const [a, b, c, d, e, f] = matrix;
  if (!matrix.every(Number.isFinite)) return null;
  // Fit matrices are diagonal. Invert their axes separately to avoid
  // overflowing or underflowing an otherwise representable fit determinant.
  if (b === 0 && c === 0) {
    const inverse: Matrix = [1 / a, 0, 0, 1 / d, -e / a, -f / d];
    return inverse.every(Number.isFinite) ? inverse : null;
  }
  const determinant = a * d - b * c;
  if (determinant === 0 || !Number.isFinite(determinant)) return null;

  const inverseA = d / determinant;
  const inverseB = -b / determinant;
  const inverseC = -c / determinant;
  const inverseD = a / determinant;
  const inverse: Matrix = [
    inverseA,
    inverseB,
    inverseC,
    inverseD,
    -(inverseA * e + inverseC * f),
    -(inverseB * e + inverseD * f),
  ];
  return inverse.every(Number.isFinite) ? inverse : null;
}

/** Map local points to board space, rotating clockwise about a board-space pivot. */
export function poseMatrix({ x, y, angle = 0, pivot }: Readonly<Pose>): Matrix {
  const degrees = angle % 360;
  if (degrees === 0) return [1, 0, 0, 1, x, y];

  const radians = degrees * (Math.PI / 180);
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  const originX = pivot?.x ?? x;
  const originY = pivot?.y ?? y;
  // The linear part rotates local offsets. The translation is the pose
  // reference point rotated about its unrotated board-space pivot.
  const dx = x - originX;
  const dy = y - originY;
  return [
    cos,
    sin,
    -sin,
    cos,
    originX + (cos * dx - sin * dy),
    originY + (sin * dx + cos * dy),
  ];
}
