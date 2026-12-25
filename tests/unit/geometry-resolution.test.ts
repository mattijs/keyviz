import { expect, test } from "vitest";
import example from "../../docs/examples/layout.json" with { type: "json" };
import { applyPoint, invert, poseMatrix } from "../../src/geometry/affine.js";
import { unionBounds } from "../../src/geometry/bounds.js";
import type { Bounds } from "../../src/geometry/bounds.js";
import { containsLocalPoint, pickElement } from "../../src/geometry/pick.js";
import { resolveGeometry } from "../../src/geometry/resolve.js";
import { fitViewport } from "../../src/geometry/viewport.js";
import { validateLayout } from "../../src/model/validate-layout.js";
import type { Element, Shape } from "../../src/model/types.js";
import sonsei from "../fixtures/keyboards/sonsei/native-approximate.json" with { type: "json" };
import synthetic from "../fixtures/synthetic/expectations.json" with { type: "json" };
import iso from "../fixtures/synthetic/f03/iso.native.json" with { type: "json" };
import split from "../fixtures/synthetic/f06/split.native.json" with { type: "json" };
import pivot from "../fixtures/synthetic/f07/pivot.native.json" with { type: "json" };
import bounds from "../fixtures/synthetic/f15/viewport.native.json" with { type: "json" };
import overlap from "../fixtures/synthetic/f17/overlap.native.json" with { type: "json" };

function fromLayout(input: unknown, id?: string) {
  const parsed = validateLayout(input);
  if (!parsed.ok) throw new Error(JSON.stringify(parsed.diagnostics));
  return parsed.value.layouts.find(
    (item) => item.id === (id ?? parsed.value.defaultLayout),
  )!.elements;
}

function expectBounds(value: Bounds | null, expected: readonly number[]) {
  expect(value).not.toBeNull();
  [value!.minX, value!.minY, value!.maxX, value!.maxY].forEach(
    (actual, index) => {
      expect(Math.abs(actual - expected[index]!)).toBeLessThanOrEqual(1e-8);
    },
  );
}

function expectPicks(
  elements: ReturnType<typeof resolveGeometry>["elements"],
  picks: readonly { world: readonly number[]; id: string | null }[],
) {
  for (const {
    world: [x, y],
    id,
  } of picks) {
    expect(
      pickElement(elements, { x: x!, y: y! })?.id ?? null,
      `${x}, ${y}`,
    ).toBe(id);
  }
}

test("F03 outline hits the ISO lip and inclusive edge and misses the notch", () => {
  const { elements } = resolveGeometry(fromLayout(iso));
  expectPicks(elements, [
    ...synthetic.f03.picks,
    { world: [0, 1], id: "enter" },
  ]);
});

test("F06 keeps negative rotated clusters, independent bounds and the split gap", () => {
  const { elements, contentBounds, diagnostics } = resolveGeometry(
    fromLayout(split),
  );
  expect(diagnostics).toEqual([]);
  expectBounds(contentBounds, synthetic.f06.contentBounds);
  for (const [index, entry] of synthetic.f06.entries.entries()) {
    const element = elements[index]!;
    expect(element.id).toBe(entry.id);
    expectBounds(element.worldBounds, entry.bounds);
    expectPicks(elements, [{ world: entry.center, id: entry.id }]);
  }
  expectPicks(elements, [synthetic.f06.gapPick]);
});

test("F07 arbitrary pivot preserves the rotated bounds, interior and exact transformed corner", () => {
  const { elements, contentBounds } = resolveGeometry(fromLayout(pivot));
  expectBounds(contentBounds, synthetic.f07.contentBounds);
  expectPicks(elements, synthetic.f07.picks);
  const element = elements[0]!;
  expect(
    pickElement(elements, applyPoint(element.transform, { x: 2, y: 1.5 }))?.id,
  ).toBe("thumb");
});

test("F15 bounds exclude zero for all-positive or all-negative positions and are null when empty", () => {
  for (const fixture of synthetic.f15.views) {
    const { elements, contentBounds } = resolveGeometry(
      fromLayout(bounds, fixture.layout),
    );
    if (fixture.contentBounds === null) expect(contentBounds).toBeNull();
    else expectBounds(contentBounds, fixture.contentBounds);
    expectPicks(elements, [{ world: fixture.pick, id: fixture.id }]);
    if (fixture.paddedOnly)
      expectPicks(elements, [{ world: fixture.paddedOnly, id: null }]);
  }
  expect(unionBounds([])).toBeNull();
  expectBounds(
    unionBounds([
      { minX: 2, minY: 3, maxX: 3, maxY: 4 },
      { minX: -4, minY: -3, maxX: -3, maxY: -2 },
    ]),
    [-4, -3, 3, 4],
  );
});

test("F17 chooses the final interactive shape and reports the true overlap only", () => {
  const { elements, contentBounds, diagnostics } = resolveGeometry(
    fromLayout(overlap),
  );
  expectBounds(contentBounds, synthetic.f17.contentBounds);
  expect(elements.map(({ id }) => id)).toEqual(synthetic.f17.drawOrder);
  expect(
    elements.filter(({ interactive }) => !interactive).map(({ id }) => id),
  ).toEqual(["decal", "blocker"]);
  expectPicks(elements, synthetic.f17.picks);
  const [under, top] = synthetic.f17.overlap;
  expect(diagnostics).toEqual([
    {
      code: "OVERLAP",
      severity: "warning",
      elementId: top,
      message: expect.stringContaining(under!),
    },
  ]);
});

test("the declared split edge picks the right half and a rotary corner misses", () => {
  const active = fromLayout(example).filter(
    ({ when }) => !when || when.spacebar === "split",
  );
  const { elements, contentBounds, diagnostics } = resolveGeometry(active);
  expectBounds(contentBounds, [-0.5, 0, 4.5, 3.5]);
  expect(diagnostics).toEqual([]);
  expectPicks(elements, [
    { world: [0.5, 3], id: "space-right" },
    { world: [4, 0.5], id: "encoder-0" },
    { world: [3.51, 0.01], id: null },
  ]);
});

test("Sonsei approximate thumb overlap probes agree with the source order", () => {
  const { elements, diagnostics } = resolveGeometry(fromLayout(sonsei));
  // Source pixel midpoints are (501.5, 390.5) and (751.5, 389.5).
  // Divide by the fixture's 65 px/u, then rotate around the respective group pivot.
  expectPicks(elements, [
    { world: [8.446365455481418, 6.560235380761749], id: "k51" },
    { world: [10.834196736687867, 6.617215273746285], id: "k57" },
  ]);
  expect(diagnostics).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        code: "OVERLAP",
        elementId: "k51",
        message: expect.stringContaining("k50"),
      }),
      expect.objectContaining({
        code: "OVERLAP",
        elementId: "k57",
        message: expect.stringContaining("k56"),
      }),
    ]),
  );
});

function body(
  id: string,
  shape: Shape,
  pose = { x: 0, y: 0, angle: 0 },
): Element {
  return { id, kind: "key", pose, shape };
}

const square: Shape = { type: "rect", w: 1, h: 1 };
const circle: Shape = { type: "circle", center: { x: 0, y: 0 }, radius: 0.5 };

test("bbox overlap without outline overlap stays quiet for a concave notch and circle corners", () => {
  const enter = fromLayout(iso)[0]!;
  const notch: Shape = { type: "rect", w: 0.25, h: 0.5 };
  const diagnosticCases = [
    [enter, body("notch", notch, { x: 0.125, y: 1.25, angle: 0 })],
    [body("rect", square), body("round", circle, { x: 1.4, y: 1.4, angle: 0 })],
    [
      body("round-1", circle),
      body("round-2", circle, { x: 0.75, y: 0.75, angle: 0 }),
    ],
    [
      body("round-1", circle),
      body("round-2", circle, { x: 0.6, y: 0.8, angle: 0 }),
    ],
  ];
  for (const elements of diagnosticCases)
    expect(resolveGeometry(elements).diagnostics).toEqual([]);
});

test("polygon crossings, aligned overlaps and identical outlines warn; rotated shared edges stay quiet", () => {
  const wide: Shape = { type: "rect", w: 3, h: 1 };
  const crossing = resolveGeometry([
    body("horizontal", wide, { x: -1.5, y: -0.5, angle: 0 }),
    body("vertical", wide, { x: 0.5, y: -1.5, angle: 90 }),
  ]);
  expect(crossing.diagnostics).toHaveLength(1);
  expect(
    resolveGeometry([body("first", square), body("same", square)]).diagnostics,
  ).toHaveLength(1);
  expect(
    resolveGeometry([
      body("first", square),
      body("aligned", square, { x: 0.5, y: 0, angle: 0 }),
    ]).diagnostics,
  ).toHaveLength(1);
  const first: Element = {
    ...body("first", square),
    pose: { x: 0, y: 0, angle: 30, pivot: { x: 0, y: 0 } },
  };
  const second: Element = {
    ...body("second", square),
    pose: { ...first.pose, x: 1 },
  };
  const resolved = resolveGeometry([first, second]);
  expect(resolved.diagnostics).toEqual([]);
  const sharedPoint = applyPoint(poseMatrix(first.pose), { x: 1, y: 0.5 });
  expect(pickElement(resolved.elements, sharedPoint)?.id).toBe("second");
});

test("picks preserve the exactly representable local slit from S04", () => {
  const slit = Number.EPSILON / 4;
  const shape: Shape = {
    type: "rect-union",
    rects: [
      { x: -1, y: 0, w: 2, h: 1 },
      { x: -1, y: 1, w: 1, h: 1 },
      { x: slit, y: 1, w: 1, h: 1 },
    ],
  };
  const { elements } = resolveGeometry([body("slit", shape)]);
  const { outline } = elements[0]!;
  expect(containsLocalPoint(outline, { x: slit / 2, y: 1.5 })).toBe(false);
  expectPicks(elements, [
    { world: [slit / 2, 1.5], id: null },
    { world: [0, 1.5], id: "slit" },
    { world: [slit, 1.5], id: "slit" },
  ]);
});

test("fractional translation preserves an edge represented in world space", () => {
  const pose = { x: 0.1, y: 0.1, angle: 0 };
  const rect: Shape = { type: "rect", w: 0.2, h: 0.2 };
  const polygon: Shape = {
    type: "polygon",
    points: [
      { x: 0, y: 0 },
      { x: 0.2, y: 0 },
      { x: 0.2, y: 0.2 },
      { x: 0, y: 0.2 },
    ],
  };
  const round: Shape = { type: "circle", center: { x: 0, y: 0 }, radius: 0.2 };
  for (const shape of [rect, polygon, round]) {
    const { elements } = resolveGeometry([body(shape.type, shape, pose)]);
    expectPicks(elements, [
      { world: [0.1 + 0.2, 0.1], id: shape.type },
      { world: [0.1 + 0.2 + 1e-8, 0.1], id: null },
    ]);
  }
});

test("fitViewport centers the padded board, adds letterboxing and suspends empty hosts", () => {
  const frame = { minX: -0.65, minY: -0.15, maxX: 4.65, maxY: 3.65 };
  const fit = fitViewport(frame, { width: 530, height: 380 })!;
  const expected = [100, 0, 0, 100, 65, 15];
  fit.forEach((value, index) =>
    expect(value).toBeCloseTo(expected[index]!, 10),
  );
  const boxed = fitViewport(
    { minX: 2, minY: -3, maxX: 4, maxY: -1 },
    { width: 300, height: 200 },
  );
  expect(boxed).toEqual([100, 0, 0, 100, -150, 300]);
  expect(fitViewport(frame, { width: 0, height: 380 })).toBeNull();
  expect(() => fitViewport(frame, { width: -1, height: 380 })).toThrow(
    expect.objectContaining({ code: "INVALID_VIEWPORT" }),
  );
  expect(() => fitViewport(frame, { width: 1, height: Infinity })).toThrow(
    expect.objectContaining({ code: "INVALID_VIEWPORT" }),
  );
  expect(() =>
    fitViewport({ ...frame, minX: 5 }, { width: 530, height: 380 }),
  ).toThrow(expect.objectContaining({ code: "INVALID_VIEWPORT" }));
});

test.each([1e-200, 1e200])(
  "a fit with finite inverse survives extreme scale %s",
  (scale) => {
    const fit = fitViewport(
      { minX: 0, minY: 0, maxX: 1, maxY: 1 },
      { width: scale, height: scale },
    );
    expect(fit).toEqual([scale, 0, 0, scale, 0, 0]);
    expect(applyPoint(invert(fit!)!, { x: scale, y: scale })).toEqual({
      x: 1,
      y: 1,
    });
  },
);
