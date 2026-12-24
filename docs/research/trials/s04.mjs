import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { performance } from "node:perf_hooks";
import { isDeepStrictEqual } from "node:util";
import { gzipSync } from "node:zlib";
import { readFileSync } from "node:fs";
import { rectUnionContour } from "../../../dist/model/outlines.js";
import iso from "../../../tests/fixtures/synthetic/f03/iso.native.json" with { type: "json" };
import stepped from "../../../tests/fixtures/synthetic/f04/stepped.native.json" with { type: "json" };
import expected from "../../../tests/fixtures/synthetic/expectations.json" with { type: "json" };

const trialDir = process.argv[2];
if (!trialDir)
  throw new Error("Pass the directory of the pinned trial dependencies.");
const requireTrial = createRequire(resolve(trialDir, "package.json"));
const { union } = requireTrial("polygon-clipping");
const packageFile = requireTrial.resolve("polygon-clipping/package.json");
const { version } = requireTrial(packageFile);
assert.equal(version, "0.15.7");

const rect = (x, y, w = 1, h = 1) => ({ x, y, w, h });
const isoKey = iso.layouts[0].elements[0];
const capsKey = stepped.layouts[0].elements[0];
const caps = [rect(0, 0, capsKey.shape.w, capsKey.shape.h)];
const staircase = Array.from({ length: 32 }, (_, i) => rect(i / 2, i / 4, 0.5));
const slit = Number.EPSILON / 4;

function owned(rects) {
  return rectUnionContour(rects)?.map(({ x, y }) => [x, y]) ?? null;
}

function candidate(rects) {
  const polygons = rects.map(({ x, y, w, h }) => [
    [
      [x, y],
      [x + w, y],
      [x + w, y + h],
      [x, y + h],
      [x, y],
    ],
  ]);
  const result = union(...polygons);
  if (result.length !== 1 || result[0].length !== 1) return null;
  const ring = result[0][0].slice(0, -1);
  const start = ring.reduce(
    (first, [x, y], index) =>
      y < ring[first][1] || (y === ring[first][1] && x < ring[first][0])
        ? index
        : first,
    0,
  );
  return [...ring.slice(start), ...ring.slice(0, start)];
}

const cases = [
  ["F03 ISO", isoKey.shape.rects, expected.f03.localContour],
  [
    "F04 physical step",
    caps,
    [
      [0, 0],
      [1.75, 0],
      [1.75, 1],
      [0, 1],
    ],
  ],
  [
    "fractional shared edge",
    [rect(-1.25, 0.5), rect(-0.25, 0.5)],
    [
      [-1.25, 0.5],
      [0.75, 0.5],
      [0.75, 1.5],
      [-1.25, 1.5],
    ],
  ],
  [
    "containment and duplicate",
    [rect(-1, -1, 3, 3), rect(0, 0), rect(-1, -1, 3, 3)],
    [
      [-1, -1],
      [2, -1],
      [2, 2],
      [-1, 2],
    ],
  ],
  [
    "three overlaps",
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
  ["corner contact", [rect(0, 0), rect(1, 1)], null],
  ["disconnected", [rect(-1.25, 0), rect(1.25, 0)], null],
  [
    "four-strip ring",
    [rect(0, 0, 3, 1), rect(0, 2, 3, 1), rect(0, 1), rect(2, 1)],
    null,
  ],
  ["collapsed input rectangle", [rect(1, 0, slit), rect(0, 0)], null],
  ["representable gap", [rect(-1, 0), rect(slit, 0)], null],
  [
    "representable slit",
    [rect(-1, 0, 2), rect(-1, 1), rect(slit, 1)],
    [
      [-1, 0],
      [1, 0],
      [1, 2],
      [slit, 2],
      [slit, 1],
      [0, 1],
      [0, 2],
      [-1, 2],
    ],
  ],
];

// Test-only ray crossing against the candidate rings. All probes avoid the
// exterior edges, so this does not impose a picking boundary policy.
function contains(points, x, y) {
  let inside = false;
  for (const [index, [px, py]] of points.entries()) {
    const [qx, qy] = points[(index + 1) % points.length];
    if (py > y !== qy > y && x < px + ((qx - px) * (y - py)) / (qy - py))
      inside = !inside;
  }
  return inside;
}

for (const [label, rects, contour] of cases) {
  assert.deepEqual(owned(rects), contour, label);
  const alternative = candidate(rects);
  const same = isDeepStrictEqual(alternative, contour);
  console.log(
    `${label}: owned matches, polygon-clipping ${same ? "matches" : JSON.stringify(alternative)}`,
  );
}

for (const run of [owned, candidate]) {
  const contour = run(isoKey.shape.rects);
  for (const {
    world: [x, y],
    id,
  } of expected.f03.picks) {
    assert.equal(
      contains(contour, x - isoKey.pose.x, y - isoKey.pose.y),
      id !== null,
    );
  }
  assert.equal(contains(run(caps), 1.5, 0.5), true);
  const largest = run(staircase);
  assert.equal(largest.length, 128);
  assert.equal(
    largest.reduce((sum, [x, y], i) => {
      const [nextX, nextY] = largest[(i + 1) % largest.length];
      return sum + x * nextY - nextX * y;
    }, 0) / 2,
    16,
  );
}
const slitRects = cases.at(-1)[1];
console.log(
  `slit center membership: owned ${contains(owned(slitRects), slit / 2, 1.5)}, polygon-clipping ${contains(candidate(slitRects), slit / 2, 1.5)}`,
);
console.log(
  "F03 probes, F04 base extension and 32-rectangle area/winding passed for both",
);

function medianMilliseconds(run, workload) {
  function batch() {
    for (const rects of workload) run(rects);
  }
  for (let i = 0; i < 3; i++) batch();
  const samples = Array.from({ length: 7 }, () => {
    const start = performance.now();
    batch();
    return performance.now() - start;
  });
  return samples.sort((a, b) => a - b)[3].toFixed(2);
}

const mixed = [
  ...Array(150).fill(caps),
  ...Array(40).fill(isoKey.shape.rects),
  ...Array(10).fill(staircase),
];
for (const [label, workload] of [
  ["mixed 200", mixed],
  ["all 32 rectangles, 200", Array(200).fill(staircase)],
]) {
  console.log(
    `${label}: owned ${medianMilliseconds(owned, workload)} ms, polygon-clipping ${medianMilliseconds(candidate, workload)} ms`,
  );
}
const browserFile = readFileSync(
  resolve(packageFile, "..", "dist/polygon-clipping.umd.min.js"),
);
console.log(
  `polygon-clipping ${version} UMD: ${browserFile.length} bytes, ${gzipSync(browserFile, { level: 9 }).length} gzip bytes`,
);
