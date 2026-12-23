import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

type Point = [number, number];
type Rect = { x: number; y: number; w: number; h: number };
type Bounds = { minX: number; minY: number; maxX: number; maxY: number };
type Address =
  | { kind: "matrix"; row: number; col: number }
  | { kind: "encoder"; index: number };
type Element = {
  id: string;
  when?: { spacebar: string };
  pose: {
    x: number;
    y: number;
    angle?: number;
    pivot?: { x: number; y: number };
  };
  shape:
    | { type: "rect"; w: number; h: number }
    | { type: "rect-union"; rects: Rect[] }
    | { type: "circle"; radius: number; center: { x: number; y: number } };
  address?: Address;
  encoder?: Address;
  legends?: { text: string }[];
};
type Binding = {
  target: Address;
  tap?: string;
  hold?: string;
  transparent?: boolean;
  turn?: { cw: string; ccw: string };
};
type Layout = {
  id: string;
  defaultLayout: string;
  layouts: [
    {
      id: string;
      options: [{ id: string; default: string; choices: { id: string }[] }];
      elements: Element[];
    },
  ];
};
type Keymap = {
  layoutId: string;
  layers: { id: string; bindings: Binding[] }[];
};
type Expectations = {
  layout: string;
  keymap: string;
  initialLayer: string;
  initialChoice: string;
  views: {
    spacebar: "one" | "split";
    layer: string;
    ids: string[];
    legends: string[][];
  }[];
  geometry: {
    contentBounds: Bounds;
    bounds: Bounds;
    k2LocalContour: Point[];
    k2Area: number;
    picks: { point: Point; one: string | null; split: string | null }[];
    export: { pixelsPerUnit: number; width: number; height: number };
  };
  invalid: ((
    | { input: "layout" | "keymap"; replace: string; value: unknown }
    | { input: "configure"; patch: Record<string, unknown> }
  ) & { code: string; path: string })[];
};

function readExample<T>(file: string): T {
  return JSON.parse(
    readFileSync(
      new URL(`../../docs/examples/${file}`, import.meta.url),
      "utf8",
    ),
  ) as T;
}

function required<T>(value: T | undefined): T {
  if (value === undefined) throw new Error("Missing paired fixture record");
  return value;
}

const expected = readExample<Expectations>("expectations.json");
const layout = readExample<Layout>(expected.layout);
const map = readExample<Keymap>(expected.keymap);
const {
  options: [spacebar],
  elements,
} = layout.layouts[0];

const active = (choice: string) =>
  elements.filter(
    (element) => !element.when || element.when.spacebar === choice,
  );

function targets(address: Address | undefined, target: Address) {
  if (target.kind === "matrix")
    return (
      address?.kind === "matrix" &&
      address.row === target.row &&
      address.col === target.col
    );
  return address?.kind === "encoder" && address.index === target.index;
}

function visibleLegends(element: Element, bindings: Binding[]) {
  const binding = bindings.find(({ target }) =>
    targets(element.address, target),
  );
  if (binding?.transparent) return ["▽"];
  if (binding?.tap)
    return binding.hold ? [binding.tap, binding.hold] : [binding.tap];
  return element.legends?.map(({ text }) => text) ?? [];
}

// Test-only arithmetic against the source shapes in this worked example.
function move(
  [x, y]: Point,
  { x: px, y: py, angle = 0, pivot = { x: px, y: py } }: Element["pose"],
  inverse = false,
): Point {
  const radians = ((inverse ? -angle : angle) * Math.PI) / 180;
  const dx = x - pivot.x + (inverse ? 0 : px);
  const dy = y - pivot.y + (inverse ? 0 : py);
  return [
    pivot.x +
      dx * Math.cos(radians) -
      dy * Math.sin(radians) -
      (inverse ? px : 0),
    pivot.y +
      dx * Math.sin(radians) +
      dy * Math.cos(radians) -
      (inverse ? py : 0),
  ];
}

function box(points: Point[]): Bounds {
  return {
    minX: Math.min(...points.map(([x]) => x)),
    minY: Math.min(...points.map(([, y]) => y)),
    maxX: Math.max(...points.map(([x]) => x)),
    maxY: Math.max(...points.map(([, y]) => y)),
  };
}

function rects(shape: Exclude<Element["shape"], { type: "circle" }>): Rect[] {
  return shape.type === "rect"
    ? [{ x: 0, y: 0, w: shape.w, h: shape.h }]
    : shape.rects;
}

function extentPoints({ pose, shape }: Element): Point[] {
  if (shape.type === "circle") {
    const [x, y] = move([shape.center.x, shape.center.y], pose);
    const r = shape.radius;
    return [
      [x - r, y - r],
      [x + r, y + r],
    ];
  }
  return rects(shape).flatMap(({ x, y, w, h }) => {
    const corners: Point[] = [
      [x, y],
      [x + w, y],
      [x + w, y + h],
      [x, y + h],
    ];
    return corners.map((corner) => move(corner, pose));
  });
}

function hit({ pose, shape }: Element, point: Point) {
  const [x, y] = move(point, pose, true);
  if (shape.type === "circle")
    return Math.hypot(x - shape.center.x, y - shape.center.y) <= shape.radius;
  return rects(shape).some(
    (r) => r.x <= x && x <= r.x + r.w && r.y <= y && y <= r.y + r.h,
  );
}

test("paired docs start at the declared layer and choice and preserve scoped selections", () => {
  expect(layout.id).toBe(map.layoutId);
  expect(layout.defaultLayout).toBe(layout.layouts[0].id);
  expect(map.layers[0]?.id).toBe(expected.initialLayer);
  expect(spacebar.default).toBe(expected.initialChoice);
  expect(
    expected.views.map(({ spacebar, layer }) => `${spacebar}/${layer}`).sort(),
  ).toEqual(
    spacebar.choices
      .flatMap(({ id }) => map.layers.map((layer) => `${id}/${layer.id}`))
      .sort(),
  );
  expect(
    active("one")
      .map(({ id }) => id)
      .filter(
        (id) =>
          ["k1", "space"].includes(id) &&
          active("split").some((element) => element.id === id),
      ),
  ).toEqual(["k1"]);
  const dormant = required(map.layers[0]?.bindings[3]);
  expect(
    active("one").some(({ address }) => targets(address, dormant.target)),
  ).toBe(false);
  expect(
    active("split").some(({ address }) => targets(address, dormant.target)),
  ).toBe(true);
});

test.each(expected.views)(
  "paired docs $spacebar/$layer agree on order, legends, bounds and picks",
  (view) => {
    const visible = active(view.spacebar);
    const layer = required(map.layers.find(({ id }) => id === view.layer));
    const { geometry } = expected;
    const content = box(visible.flatMap(extentPoints));
    expect(visible.map(({ id }) => id)).toEqual(view.ids);
    expect(
      visible.map((element) => visibleLegends(element, layer.bindings)),
    ).toEqual(view.legends);
    expect(content).toEqual(geometry.contentBounds);
    const { minX, minY, maxX, maxY } = content;
    const bounds = {
      minX: minX - 0.15,
      minY: minY - 0.15,
      maxX: maxX + 0.15,
      maxY: maxY + 0.15,
    };
    expect(bounds).toEqual(geometry.bounds);
    expect(
      Math.round((bounds.maxX - bounds.minX) * geometry.export.pixelsPerUnit),
    ).toBe(geometry.export.width);
    expect(
      Math.round((bounds.maxY - bounds.minY) * geometry.export.pixelsPerUnit),
    ).toBe(geometry.export.height);

    for (const pick of geometry.picks) {
      expect(
        [...visible].reverse().find((element) => hit(element, pick.point))
          ?.id ?? null,
      ).toBe(pick[view.spacebar]);
    }
  },
);

test("paired ISO contour is the union of the two authored rectangles", () => {
  const shape = required(elements.find(({ id }) => id === "k2")).shape;
  if (shape.type !== "rect-union")
    throw new Error("Expected paired rect union");
  const [r1, r2] = shape.rects;
  const top = required(r1);
  const stem = required(r2);
  const bottom = stem.y + stem.h;
  expect(expected.geometry.k2LocalContour).toEqual([
    [top.x, top.y],
    [top.w, top.y],
    [top.w, bottom],
    [stem.x, bottom],
    [stem.x, top.h],
    [top.x, top.h],
  ]);
  expect(top.w * top.h + stem.w * (bottom - top.h)).toBe(
    expected.geometry.k2Area,
  );
});

function pointerParent(tree: unknown, pointer: string) {
  const segments = pointer.slice(1).split("/");
  const key = required(segments.pop());
  const parent = segments.reduce<Record<string, unknown>>(
    (owner, segment) => required(owner[segment]) as Record<string, unknown>,
    tree as Record<string, unknown>,
  );
  expect(Object.hasOwn(parent, key)).toBe(true);
  return { parent, key };
}

test.each(expected.invalid)(
  "paired negative fixture $code targets $path",
  (entry) => {
    if (entry.input === "configure") {
      const { parent, key } = pointerParent(entry.patch, entry.path);
      expect(parent[key]).toBe(
        entry.code === "UNKNOWN_LAYER" ? "unknown" : "sepia",
      );
      return;
    }
    const input = entry.input === "layout" ? layout : map;
    const copy = structuredClone(input);
    const original = pointerParent(input, entry.replace);
    const { parent, key } = pointerParent(copy, entry.replace);
    expect(parent[key]).toEqual(original.parent[original.key]);
    expect(parent[key]).not.toEqual(entry.value);
    const target = pointerParent(copy, entry.path);
    parent[key] = entry.value;
    expect(parent[key]).toEqual(entry.value);
    expect(original.parent[original.key]).not.toEqual(entry.value);
    expect(target.parent[target.key]).toBeDefined();
  },
);
