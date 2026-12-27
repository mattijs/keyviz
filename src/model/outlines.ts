import type { Point, Rect } from "./types.js";

const floatBits = new DataView(new ArrayBuffer(8));

// Every finite double is an integer multiple of 2^-1074. Using that unit
// gives an exact orientation when the floating-point determinant is uncertain.
function exactCoordinate(value: number): bigint {
  floatBits.setFloat64(0, value);
  const bits = floatBits.getBigUint64(0);
  const exponent = (bits >> 52n) & 0x7ffn;
  const mantissa = bits & 0xfffffffffffffn;
  const magnitude =
    exponent === 0n
      ? mantissa
      : (mantissa | 0x10000000000000n) << (exponent - 1n);
  return value < 0 ? -magnitude : magnitude;
}

export function orientation(a: Point, b: Point, c: Point): number {
  if ((a.x === b.x && b.x === c.x) || (a.y === b.y && b.y === c.y)) return 0;
  const left = (b.x - a.x) * (c.y - a.y);
  const right = (b.y - a.y) * (c.x - a.x);
  const det = left - right;
  const error = 4 * Number.EPSILON * (Math.abs(left) + Math.abs(right));
  if (Math.abs(det) > Math.max(error, 2 ** -1022)) return Math.sign(det);

  const ax = exactCoordinate(a.x);
  const ay = exactCoordinate(a.y);
  const exact =
    (exactCoordinate(b.x) - ax) * (exactCoordinate(c.y) - ay) -
    (exactCoordinate(b.y) - ay) * (exactCoordinate(c.x) - ax);
  return exact === 0n ? 0 : exact > 0n ? 1 : -1;
}

function between(a: Point, b: Point, c: Point): boolean {
  return (
    b.x >= Math.min(a.x, c.x) &&
    b.x <= Math.max(a.x, c.x) &&
    b.y >= Math.min(a.y, c.y) &&
    b.y <= Math.max(a.y, c.y)
  );
}

function rangesOverlap(a: number, b: number, c: number, d: number): boolean {
  return Math.min(a, b) <= Math.max(c, d) && Math.min(c, d) <= Math.max(a, b);
}

function segmentsMeet(a: Point, b: Point, c: Point, d: Point): boolean {
  return (
    rangesOverlap(a.x, b.x, c.x, d.x) &&
    rangesOverlap(a.y, b.y, c.y, d.y) &&
    orientation(a, b, c) * orientation(a, b, d) <= 0 &&
    orientation(c, d, a) * orientation(c, d, b) <= 0
  );
}

/** A simple polygon of finite points, with either winding and implicit closure. */
export function isSimplePolygon(points: readonly Point[]): boolean {
  const count = points.length;
  if (count < 3) return false;
  const seen = new Set<string>();
  for (const [i, a] of points.entries()) {
    const key = `${a.x},${a.y}`;
    if (seen.has(key)) return false;
    seen.add(key);
    const b = points[(i + 1) % count]!;
    const c = points[(i + 2) % count]!;
    if ((between(a, c, b) || between(b, a, c)) && orientation(a, b, c) === 0)
      return false;
    for (let j = i + 2; j < count; j++) {
      if (i === 0 && j === count - 1) continue;
      if (segmentsMeet(a, b, points[j]!, points[(j + 1) % count]!))
        return false;
    }
  }
  // A closed path with no contact or backtracking also cannot be collinear.
  return true;
}

function edgeIndices(edges: number[]): Map<number, number> {
  return new Map(
    [...new Set(edges)]
      .sort((a, b) => a - b)
      .map((edge, index) => [edge, index]),
  );
}

/** Trace one simple exterior using cells split at rectangle edges. */
function traceRectUnion(rects: readonly Rect[]) {
  const boxes = rects.map(({ x, y, w, h }) => ({
    x,
    y,
    right: x + w,
    bottom: y + h,
  }));
  if (
    boxes.some(
      ({ x, y, right, bottom }) =>
        right <= x ||
        bottom <= y ||
        !Number.isFinite(right) ||
        !Number.isFinite(bottom),
    )
  )
    return null;

  const xs = edgeIndices(boxes.flatMap(({ x, right }) => [x, right]));
  const ys = edgeIndices(boxes.flatMap(({ y, bottom }) => [y, bottom]));
  const stride = xs.size;
  const height = ys.size - 1;
  const cells = new Uint8Array(stride * ys.size);
  for (const { x, y, right, bottom } of boxes) {
    const left = xs.get(x)!;
    const rightEdge = xs.get(right)!;
    for (let row = ys.get(y)!; row < ys.get(bottom)!; row++) {
      cells.fill(1, row * stride + left, row * stride + rightEdge);
    }
  }

  // Exposed edges of occupied cells form clockwise loops. Two outgoing
  // edges at a vertex mean a corner contact or pinch. A second loop means
  // an island or a hole. Both are invalid even in inactive variants.
  const edges = new Map<number, number>();
  function add(from: number, to: number): boolean {
    if (edges.has(from)) return false;
    edges.set(from, to);
    return true;
  }
  for (let row = 0; row < height; row++) {
    for (let col = 0; col < stride - 1; col++) {
      const topLeft = row * stride + col;
      if (!cells[topLeft]) continue;
      const topRight = topLeft + 1;
      const bottomLeft = topLeft + stride;
      const bottomRight = bottomLeft + 1;
      if (!cells[topLeft - stride] && !add(topLeft, topRight)) return null;
      if (!cells[topRight] && !add(topRight, bottomRight)) return null;
      if (!cells[bottomLeft] && !add(bottomRight, bottomLeft)) return null;
      if ((col === 0 || !cells[topLeft - 1]) && !add(bottomLeft, topLeft))
        return null;
    }
  }

  const start = edges.keys().next().value;
  if (start === undefined) return null;
  // Row-major insertion starts at the top-leftmost vertex. Keep only turns
  // along the clockwise path, dropping intermediate grid vertices on edges.
  const corners = [start];
  let current = start;
  let previousStep = 0;
  do {
    const next = edges.get(current);
    if (next === undefined) return null;
    const step = next - current;
    if (current !== start && step !== previousStep) corners.push(current);
    previousStep = step;
    edges.delete(current);
    current = next;
  } while (current !== start);
  return edges.size === 0 ? { corners, xs, ys } : null;
}

export function hasSimpleRectUnion(rects: readonly Rect[]): boolean {
  return traceRectUnion(rects) !== null;
}

/** Return the validated union's canonical boundary, or null for invalid topology. */
export function rectUnionContour(rects: readonly Rect[]): Point[] | null {
  const trace = traceRectUnion(rects);
  if (trace === null) return null;
  const xs = [...trace.xs.keys()];
  const ys = [...trace.ys.keys()];
  return trace.corners.map((corner) => ({
    x: xs[corner % xs.length]!,
    y: ys[Math.floor(corner / xs.length)]!,
  }));
}
