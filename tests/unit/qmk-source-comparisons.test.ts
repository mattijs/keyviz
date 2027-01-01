import { expect, test } from "vitest";
import { pickElement, resolveGeometry } from "../../src/geometry/index.js";
import { validateLayout } from "../../src/model/validate-layout.js";
import wt60Qmk from "../fixtures/keyboards/wt60-d/qmk-keyboard.json" with { type: "json" };
import { wt60NativeReference } from "../fixtures/keyboards/wt60-d/native-reference.js";
import synthetic from "../fixtures/synthetic/expectations.json" with { type: "json" };
import padNative from "../fixtures/synthetic/f01/macropad.native.json" with { type: "json" };
import padQmk from "../fixtures/synthetic/f01/macropad.qmk.json" with { type: "json" };

function nativeGeometry(input: unknown) {
  const validated = validateLayout(input);
  if (!validated.ok) throw new Error(JSON.stringify(validated.diagnostics));
  const { layouts, defaultLayout } = validated.value;
  return resolveGeometry(
    layouts.find(({ id }) => id === defaultLayout)!.elements,
  );
}

type QmkSourceRect = {
  x: number;
  y: number;
  w?: number;
  h?: number;
  matrix: readonly number[];
  label: string;
};

const wt60Sources: Record<"ansi" | "iso", readonly QmkSourceRect[]> = {
  ansi: wt60Qmk.layouts.LAYOUT_60_ansi.layout,
  iso: wt60Qmk.layouts.LAYOUT_60_iso.layout,
};

test("F01 QMK source has six ordered unit rectangles matching the native pad", () => {
  const { f01 } = synthetic;
  const qmk = padQmk.layouts.LAYOUT_pad.layout;
  // These records omit dimensions and rotation, so only the unit rectangle is sourced.
  expect(qmk).toEqual(
    f01.worldOrigins.map(([x, y], i) => ({
      x,
      y,
      matrix: f01.matrix[i],
      label: f01.defaultLegends.qmk[i],
    })),
  );
  const { elements, contentBounds, diagnostics } = nativeGeometry(padNative);
  expect(diagnostics).toEqual([]);
  expect(elements.map(({ id }) => id)).toEqual(f01.ids);
  const [minX, minY, maxX, maxY] = f01.contentBounds;
  expect(contentBounds).toEqual({ minX, minY, maxX, maxY });
  for (const [i, body] of elements.entries()) {
    const [x, y] = f01.worldOrigins[i]!;
    expect(body.outline).toEqual({ type: "rect", w: 1, h: 1 });
    expect(body.transform).toEqual([1, 0, 0, 1, x, y]);
    expect(pickElement(elements, { x: x! + 0.5, y: y! + 0.5 })?.id).toBe(
      body.id,
    );
  }
  expect(pickElement(elements, { x: 3.125, y: 1.5 })).toBeNull();
});

test.each([
  ["ansi", 61],
  ["iso", 62],
] as const)(
  "WT60-D %s QMK source order and per-matrix geometry match the physical reference except for the ISO lip",
  (variant, count) => {
    const source = wt60Sources[variant];
    const native = wt60NativeReference(variant);
    const physical = native.layouts[0]!.elements;
    const addresses = physical.map(({ address }) => {
      if (address?.kind !== "matrix")
        throw new Error("Missing WT60-D matrix address");
      return [address.row, address.col];
    });
    expect(source).toHaveLength(count);
    expect(physical).toHaveLength(count);
    expect(new Set(addresses.map(String)).size).toBe(count);
    const qmkOrder = source.map(({ matrix }) => matrix);
    const expectedOrder = addresses.slice();
    if (variant === "iso") {
      // Native Enter follows ] in the upper row, QMK Enter follows # in the home row.
      const [enter] = expectedOrder.splice(27, 1);
      expect(enter).toEqual([1, 13]);
      expect(qmkOrder[39]).toEqual([2, 12]);
      expectedOrder.splice(40, 0, enter!);
    }
    expect(qmkOrder).toEqual(expectedOrder);
    const byMatrix = new Map(
      addresses.map((address, index) => [String(address), physical[index]!]),
    );
    for (const { x, y, w = 1, h = 1, matrix, label, ...other } of source) {
      const key = byMatrix.get(String(matrix))!;
      expect(other, `unexpected physical fields at ${matrix}`).toEqual({});
      expect(
        key.legends?.map(({ text }) => text),
        `legend at ${matrix}`,
      ).toEqual([label]);
      expect(key.pose, `pose at ${matrix}`).toEqual({ x, y });
      if (variant === "iso" && key.id === "enter") {
        expect([x, y, w, h]).toEqual([13.75, 1, 1.25, 2]);
        expect(key.shape.type).toBe("rect-union");
      } else {
        expect(key.shape, `${label} at ${matrix}`).toEqual({
          type: "rect",
          w,
          h,
        });
      }
    }
    const { contentBounds, diagnostics } = nativeGeometry(native);
    expect(contentBounds).toEqual({ minX: 0, minY: 0, maxX: 15, maxY: 5 });
    expect(diagnostics).toEqual([]);
    expect({
      minX: Math.min(...source.map(({ x }) => x)),
      minY: Math.min(...source.map(({ y }) => y)),
      maxX: Math.max(...source.map(({ x, w = 1 }) => x + w)),
      maxY: Math.max(...source.map(({ y, h = 1 }) => y + h)),
    }).toEqual(contentBounds);
  },
);

test("WT60-D ISO lip is native-only; below it the isolated notch misses and both boards hit #", () => {
  const { elements } = nativeGeometry(wt60NativeReference("iso"));
  const enter = elements.find(({ id }) => id === "enter")!;
  expect(enter.worldBounds).toEqual({ minX: 13.5, minY: 1, maxX: 15, maxY: 3 });
  for (const { x, y, native, isolated, qmk } of [
    { x: 13.625, y: 1.5, native: "enter", isolated: "enter", qmk: [] },
    { x: 13.625, y: 2.5, native: "hash", isolated: null, qmk: [[2, 12]] },
    { x: 14.375, y: 2.5, native: "enter", isolated: "enter", qmk: [[1, 13]] },
    { x: 15.125, y: 1.5, native: null, isolated: null, qmk: [] },
  ]) {
    expect(pickElement(elements, { x, y })?.id ?? null, `${x}, ${y}`).toBe(
      native,
    );
    expect(pickElement([enter], { x, y })?.id ?? null, `${x}, ${y}`).toBe(
      isolated,
    );
    // All probes are away from edges. Use raw source rectangle interiors without
    // projecting source keys into native elements or calling an adapter.
    const hits = wt60Sources.iso.filter(
      ({ x: left, y: top, w = 1, h = 1 }) =>
        left < x && x < left + w && top < y && y < top + h,
    );
    expect(
      hits.map(({ matrix }) => matrix),
      `${x}, ${y}`,
    ).toEqual(qmk);
  }
  expect(enter.outline).toEqual({
    type: "polygon",
    points: [
      { x: -0.25, y: 0 },
      { x: 1.25, y: 0 },
      { x: 1.25, y: 2 },
      { x: 0, y: 2 },
      { x: 0, y: 1 },
      { x: -0.25, y: 1 },
    ],
  });
  expect(wt60Sources.iso[39]).toMatchObject({ label: "#", matrix: [2, 12] });
});
