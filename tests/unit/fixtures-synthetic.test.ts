import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import expected from "../fixtures/synthetic/expectations.json" with { type: "json" };
import padKle from "../fixtures/synthetic/f01/macropad.kle.json" with { type: "json" };
import padNative from "../fixtures/synthetic/f01/macropad.native.json" with { type: "json" };
import padQmk from "../fixtures/synthetic/f01/macropad.qmk.json" with { type: "json" };
import padVia from "../fixtures/synthetic/f01/macropad.via.json" with { type: "json" };
import isoKle from "../fixtures/synthetic/f03/iso.kle.json" with { type: "json" };
import isoNative from "../fixtures/synthetic/f03/iso.native.json" with { type: "json" };
import isoVia from "../fixtures/synthetic/f03/iso.via.json" with { type: "json" };
import steppedKle from "../fixtures/synthetic/f04/stepped.kle.json" with { type: "json" };
import steppedNative from "../fixtures/synthetic/f04/stepped.native.json" with { type: "json" };
import splitKle from "../fixtures/synthetic/f06/split.kle.json" with { type: "json" };
import splitNative from "../fixtures/synthetic/f06/split.native.json" with { type: "json" };
import legacy from "../fixtures/synthetic/f12/legacy.kle.json" with { type: "json" };
import literal from "../fixtures/synthetic/f12/literal.native.json" with { type: "json" };
import modern from "../fixtures/synthetic/f12/modern.kle.json" with { type: "json" };
import ambiguous from "../fixtures/synthetic/f14/ambiguous-definition.json" with { type: "json" };
import viewport from "../fixtures/synthetic/f15/viewport.native.json" with { type: "json" };
import packed from "../fixtures/synthetic/packed/unequal-coverage.via.json" with { type: "json" };

function required<T>(value: T | undefined): T {
  if (value === undefined) throw new Error("Missing fixture record");
  return value;
}

function readMalformed(name: string) {
  return readFileSync(
    new URL(`../fixtures/synthetic/f14/${name}`, import.meta.url),
    "utf8",
  );
}

function contains(
  [left = 0, top = 0, right = 0, bottom = 0]: number[],
  [x = 0, y = 0]: number[],
) {
  return left <= x && x <= right && top <= y && y <= bottom;
}

function polygonArea(points: number[][]) {
  return (
    Math.abs(
      points.reduce((sum, point, index) => {
        const next = required(points[(index + 1) % points.length]);
        return (
          sum +
          required(point[0]) * required(next[1]) -
          required(next[0]) * required(point[1])
        );
      }, 0),
    ) / 2
  );
}

test("F01 keeps the six positions, outlines and format-specific labels in source order", () => {
  const { f01 } = expected;
  const { elements } = required(padNative.layouts[0]);
  const qmk = padQmk.layouts.LAYOUT_pad.layout;
  const via = padVia.layouts.keymap
    .flat()
    .filter((item) => typeof item === "string");

  expect(elements).toHaveLength(f01.keyCount);
  expect(elements.map(({ id }) => id)).toEqual(f01.ids);
  expect(padKle.map((row) => row.length)).toEqual([3, 3]);
  expect(elements.map(({ pose }) => [pose.x, pose.y])).toEqual(
    f01.worldOrigins,
  );
  expect(qmk.map(({ x, y }) => [x, y])).toEqual(f01.worldOrigins);
  expect(
    elements.map(({ shape: { w, h } }) => [
      [0, 0],
      [w, 0],
      [w, h],
      [0, h],
    ]),
  ).toEqual(elements.map(() => f01.localContour));
  expect(f01.contentBounds).toEqual([
    0,
    0,
    padVia.matrix.cols,
    padVia.matrix.rows,
  ]);
  expect(elements.map(({ address: { row, col } }) => [row, col])).toEqual(
    f01.matrix,
  );
  expect(qmk.map(({ matrix }) => matrix)).toEqual(f01.matrix);
  expect(via).toEqual(f01.matrix.map(([row, col]) => `${row},${col}`));
  expect(via).toHaveLength(f01.defaultLegends.via.length);
  expect(elements.map(({ legends }) => legends[0]?.text)).toEqual(
    f01.defaultLegends.native,
  );
  expect(padKle.flat()).toEqual(f01.defaultLegends.kle);
  expect(qmk.map(({ label }) => label)).toEqual(f01.defaultLegends.qmk);
});

test("F03 has two overlapping rectangles, one seam-free contour and an empty notch", () => {
  const { f03 } = expected;
  const { pose, shape, id } = required(
    required(isoNative.layouts[0]).elements[0],
  );
  const [base, lip] = shape.rects;
  const first = required(base);
  const second = required(lip);
  const kle = {
    x: pose.x,
    w: first.w,
    h: first.h,
    x2: second.x,
    y2: second.y,
    w2: second.w,
    h2: second.h,
  };
  expect(isoKle).toEqual([[kle, "Enter"]]);
  expect(isoVia.layouts.keymap).toEqual([[{ ...kle, a: 0 }, "0,0"]]);
  expect(f03.localContour).toEqual([
    [second.x, first.y],
    [first.w, first.y],
    [first.w, first.h],
    [first.x, first.h],
    [first.x, second.h],
    [second.x, second.h],
  ]);
  expect(polygonArea(f03.localContour)).toBe(f03.area);
  expect([
    pose.x + second.x,
    pose.y,
    pose.x + first.w,
    pose.y + first.h,
  ]).toEqual(f03.contentBounds);
  for (const pick of f03.picks) {
    const hit = shape.rects.some(({ x, y, w, h }) =>
      contains(
        [pose.x + x, pose.y + y, pose.x + x + w, pose.y + y + h],
        pick.world,
      ),
    );
    expect(hit ? id : null).toBe(pick.id);
  }
});

test("F04 preserves the physical step, single-key flags and inert decal", () => {
  const { elements } = required(steppedNative.layouts[0]);
  expect(
    elements.map(({ id, pose, shape, appearance }) => ({
      id,
      originX: pose.x,
      physicalWidth: shape.w,
      flags: appearance ?? {},
    })),
  ).toEqual(
    expected.f04.entries.map(({ id, originX, physicalWidth, flags }) => ({
      id,
      originX,
      physicalWidth,
      flags,
    })),
  );
  expect(steppedKle[0]?.[0]).toMatchObject({
    w: expected.f04.entries[0]?.faceWidth,
    w2: 1.75,
    l: true,
    g: true,
  });
  for (const { world, id } of expected.f04.picks) {
    expect(
      elements.find(
        ({ kind, pose, shape }) =>
          kind === "key" &&
          contains([pose.x, pose.y, pose.x + shape.w, pose.y + shape.h], world),
      )?.id ?? null,
    ).toBe(id);
  }
});

test("F06 rotates staggered halves around board pivots and retains native position holes", () => {
  const { f06 } = expected;
  const { elements } = required(splitNative.layouts[0]);
  expect(elements.map(({ address }) => address.index)).toEqual(f06.positions);
  expect(splitKle.flat().filter((entry) => typeof entry === "string")).toEqual([
    "L0",
    "L2",
    "R4",
    "R7",
  ]);
  const bounds = elements.map(({ id, pose, shape }, index) => {
    const pivot = pose.pivot;
    const dx = pose.x - pivot.x;
    const dy = pose.y - pivot.y;
    const direction = pose.angle / 90;
    const x0 = pivot.x - direction * dy;
    const x1 = x0 - direction * shape.h;
    const y0 = pivot.y + direction * dx;
    const y1 = y0 + direction * shape.w;
    const box = [
      Math.min(x0, x1),
      Math.min(y0, y1),
      Math.max(x0, x1),
      Math.max(y0, y1),
    ];
    expect({
      id,
      origin: [pose.x, pose.y],
      angle: pose.angle,
      pivot: [pivot.x, pivot.y],
      bounds: box,
      center: [(x0 + x1) / 2, (y0 + y1) / 2],
    }).toEqual(f06.entries[index]);
    return box;
  });
  const [left, top, right, bottom] = [0, 1, 2, 3].map((axis) =>
    bounds.map((box) => required(box[axis])),
  );
  expect([
    Math.min(...required(left)),
    Math.min(...required(top)),
    Math.max(...required(right)),
    Math.max(...required(bottom)),
  ]).toEqual(f06.contentBounds);
  expect(bounds.some((box) => contains(box, f06.gapPick.world))).toBe(false);
});

test("F12 has legacy inheritance, all modern slots and literal text in native data", () => {
  const [legacyFirst, legacySecond] = legacy;
  const [metadata, row] = modern;
  const spec = expected.f12;
  expect(legacyFirst).toEqual([
    {
      c: spec.legacy.color,
      t: spec.legacy.textColor,
      f: spec.legacy.fontSizes[0],
      f2: spec.legacy.fontSizes[1],
      w: 1.5,
      h: 1.25,
    },
    ...spec.legacy.entries.slice(0, 2).map(({ legends }) => legends.join("\n")),
  ]);
  expect(legacySecond).toEqual([""]);
  expect(metadata).toEqual(spec.modern.metadata);
  expect(row).toEqual([
    {
      a: 0,
      c: spec.modern.color,
      t: spec.modern.textColor,
      f: spec.modern.defaultFontSize,
      fa: spec.modern.slots.map((slot) => slot[2]),
      w: 1.25,
    },
    spec.modern.slots.map((slot) => slot[1]).join("\n"),
    { a: 7 },
    spec.modern.centerAfterAlignmentChange,
    spec.modern.longCenter,
  ]);
  expect(new Set(spec.modern.slots.map((slot) => slot[0])).size).toBe(12);
  expect(
    literal.layouts[0]?.elements[0]?.legends.map(({ text }) => text),
  ).toEqual([
    spec.modern.centerAfterAlignmentChange,
    spec.modern.literalMultiline,
  ]);
});

test("F14 keeps the syntax, structural, numeric, reserved-key and byte-limit failures distinct", () => {
  const [badSyntax, badRow, nonfinite, prototype] = expected.f14.invalidKle;
  expect(() => JSON.parse(readMalformed(required(badSyntax).file))).toThrow(
    SyntaxError,
  );
  expect(JSON.parse(readMalformed(required(badRow).file))).toEqual([
    ["Safe", 42],
  ]);
  expect(JSON.parse(readMalformed(required(nonfinite).file))).toEqual([
    [{ w: Infinity }, "Too wide"],
  ]);
  const rawPrototype: [Record<string, unknown>, string] = JSON.parse(
    readMalformed(required(prototype).file),
  )[0];
  expect(Object.hasOwn(rawPrototype[0], "__proto__")).toBe(true);
  expect(Object.getPrototypeOf(rawPrototype[0])).toBe(Object.prototype);
  expect(rawPrototype[0].constructor).toBe("fixture-only");
  expect(Object.keys(ambiguous).sort()).toEqual(["layouts", "matrix", "name"]);
  expect(expected.f14.ambiguous.possibleDialects).toEqual(["via", "vial"]);

  const limit = expected.f14.oversized;
  const source = JSON.stringify([["x".repeat(limit.limitBytes - 5)]]);
  expect(Buffer.byteLength(source, "utf8")).toBe(limit.inputBytes);
  expect(Buffer.byteLength(source, "utf8")).toBe(limit.limitBytes + 1);

  const [zero, polygon] = expected.f14.nativePatches;
  const { elements } = required(padNative.layouts[0]);
  const shape = required(elements[0]).shape;
  expect(shape.w).toBeGreaterThan(0);
  expect(zero).toEqual({
    path: "/layouts/0/elements/0/shape/w",
    value: 0,
    code: "INVALID_SHAPE",
  });
  expect(polygon?.value).toMatchObject({
    type: "polygon",
    points: [
      { x: 0, y: 0 },
      { x: 3, y: 2 },
      { x: 0, y: 2 },
      { x: 2, y: 0 },
    ],
  });
});

test.each(expected.f15.views)(
  "F15 uses independent bounds and picks for $layout",
  (spec) => {
    const layout = required(
      viewport.layouts.find(({ id }) => id === spec.layout),
    );
    const [element] = layout.elements;
    expect(layout.elements.map(({ id }) => id)).toEqual(spec.ids);
    const rect = element
      ? [
          element.pose.x,
          element.pose.y,
          element.pose.x + element.shape.w,
          element.pose.y + element.shape.h,
        ]
      : null;
    expect(rect).toEqual(spec.contentBounds);
    const padded = rect
      ? rect.map(
          (edge, index) => edge + expected.f15.padding * (index < 2 ? -1 : 1),
        )
      : [0, 0, 1, 1];
    padded.forEach((value, index) =>
      expect(value).toBeCloseTo(required(spec.bounds[index]), 8),
    );
    expect(rect && contains(rect, spec.pick) ? element?.id : null).toBe(
      spec.id,
    );
    if (rect && spec.paddedOnly) {
      expect(contains(padded, spec.paddedOnly)).toBe(true);
      expect(contains(rect, spec.paddedOnly)).toBe(false);
    }
  },
);

test("packed VIA choices can have equal aligned bounds and different coverage", () => {
  const spec = expected.packed;
  expect(packed.layouts.keymap).toEqual([
    [{ a: 0, w: 2 }, "0,0\n\n\n0,0", "0,1\n\n\n0,0"],
    [{ x: 4 }, "0,0\n\n\n0,1", { x: 1 }, "0,1\n\n\n0,1"],
  ]);
  const [tx, ty] = spec.alternateTranslation;
  const aligned = spec.alternateRawBounds.map(
    (coordinate, index) => coordinate + required(index % 2 === 0 ? tx : ty),
  );
  expect(aligned).toEqual(spec.alignedBounds);
  expect(aligned).toEqual(spec.defaultRawBounds);
  expect(spec.defaultCoverage.some((rect) => contains(rect, spec.sample))).toBe(
    true,
  );
  expect(
    spec.alternateAlignedCoverage.some((rect) => contains(rect, spec.sample)),
  ).toBe(false);
  const area = (rects: number[][]) =>
    rects.reduce(
      (sum, box) =>
        sum +
        (required(box[2]) - required(box[0])) *
          (required(box[3]) - required(box[1])),
      0,
    );
  expect(area(spec.defaultCoverage)).toBe(spec.defaultArea);
  expect(area(spec.alternateAlignedCoverage)).toBe(spec.alternateArea);
});
