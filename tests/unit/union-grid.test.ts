import { expect, test } from "vitest";
import { hasSimpleRectUnion } from "../../src/model/outlines.js";

// Independent of boundary traversal: both foreground and background must
// be edge-connected, including the empty border around the 4 × 3 sample.
function connected(cells: Set<number>) {
  const start = cells.values().next().value;
  if (start === undefined) return false;
  const visited = new Set([start]);
  for (const cell of visited) {
    for (const neighbor of [cell - 1, cell + 1, cell - 8, cell + 8]) {
      if (cells.has(neighbor)) visited.add(neighbor);
    }
  }
  return visited.size === cells.size;
}

test("all nonempty 4 × 3 masks agree with a flood-fill oracle", () => {
  for (let mask = 1; mask < 1 << 12; mask++) {
    const filled = new Set<number>();
    const empty = new Set<number>();
    const rects = [];
    for (let y = 0; y <= 4; y++) {
      for (let x = 0; x <= 5; x++) {
        const bit = (y - 1) * 4 + x - 1;
        const cell = y * 8 + x;
        if (x >= 1 && x <= 4 && y >= 1 && y <= 3 && mask & (1 << bit)) {
          filled.add(cell);
          rects.push({ x, y, w: 1, h: 1 });
        } else empty.add(cell);
      }
    }
    const simple = connected(filled) && connected(empty);
    expect(hasSimpleRectUnion(rects), mask.toString(2)).toBe(simple);
  }
});
