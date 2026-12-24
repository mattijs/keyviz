import { expect, test } from "vitest";
import { parseCompact } from "../../src/adapters/compact.js";
import { parseLayout, parseNative } from "../../src/adapters/index.js";
import type { ValidationLimits } from "../../src/adapters/index.js";
import type { Result } from "../../src/core/index.js";
import expected from "../fixtures/compact.native.json" with { type: "json" };
import pad from "../fixtures/synthetic/f01/macropad.native.json" with { type: "json" };

const example = {
  name: "My Keyboard",
  keys: [
    { id: "esc", x: 0, y: 0, label: "Esc" },
    { id: "q", x: 1.5, y: 1, label: "Q" },
    { id: "space", x: 3, y: 4, w: 6.25 },
    { id: "knob", x: 14, y: 0, type: "encoder" },
  ],
};

function value<T>(result: Result<T>): T {
  expect(result.diagnostics).toEqual([]);
  if (!result.ok) throw new Error("Expected valid layout");
  return result.value;
}

function problems(result: Result<unknown>) {
  expect(result.ok).toBe(false);
  expect(result).not.toHaveProperty("value");
  return result.diagnostics.map(({ code, path }) => [code, path]);
}

test("expands the four-key example and reloads the same native JSON", () => {
  const source = Object.freeze({
    name: example.name,
    keys: Object.freeze(example.keys.map((key) => Object.freeze({ ...key }))),
  });
  const document = value(parseCompact(source));
  expect(document).toEqual(expected);
  expect(value(parseCompact(JSON.stringify(source)))).toEqual(expected);
  expect(value(parseNative(JSON.stringify(document)))).toEqual(expected);
  expect(source).toEqual(example);
  for (const element of document.layouts[0]!.elements) {
    expect(element).not.toHaveProperty("address");
    expect(element).not.toHaveProperty("position");
    expect(element).not.toHaveProperty("encoder");
  }
});

test("matches the F01 native IDs, world poses, shapes and legend text by source order", () => {
  const document = value(
    parseCompact({
      name: "Macropad",
      keys: [
        { id: "a", x: 0, y: 0, label: "A" },
        { id: "b", x: 1, y: 0, label: "B" },
        { id: "c", x: 2, y: 0, label: "C" },
        { id: "d", x: 0, y: 1, label: "D" },
        { id: "e", x: 1, y: 1, label: "E" },
        { id: "f", x: 2, y: 1, label: "F" },
      ],
    }),
  );
  function project({
    id,
    pose,
    shape,
    legends,
  }: {
    id: string;
    pose: { x: number; y: number };
    shape: unknown;
    legends?: { text: string }[];
  }) {
    return { id, pose, shape, labels: legends?.map(({ text }) => text) };
  }
  expect(document.layouts[0]!.elements.map(project)).toEqual(
    pad.layouts[0]!.elements.map(project),
  );
});

test("preserves explicit IDs, negative and fractional geometry, and literal labels", () => {
  const text = '<svg onload="alert(1)"> & かな';
  const keys = [
    { id: "  a / ~  ", x: -0.5, y: -2, h: 1.25, type: "key", label: text },
    { id: "b", x: 2, y: 1, type: "encoder", label: "" },
    { id: "c", x: 0, y: 0 },
  ];
  const document = value(
    parseCompact({ name: " Display ", id: "  ID  ", keys }),
  );
  expect(document).toMatchObject({ name: " Display ", id: "  ID  " });
  const [a, b, c] = document.layouts[0]!.elements;
  expect(a).toEqual({
    id: "  a / ~  ",
    kind: "key",
    pose: { x: -0.5, y: -2 },
    shape: { type: "rect", w: 1, h: 1.25 },
    legends: [{ text, anchor: "center" }],
  });
  expect(b?.legends).toEqual([{ text: "", anchor: "center" }]);
  expect(c).not.toHaveProperty("legends");
  expect(value(parseCompact({ name: "Empty", keys: [] }))).toEqual({
    schemaVersion: 1,
    id: "Empty",
    name: "Empty",
    defaultLayout: "main",
    units: "u",
    layouts: [{ id: "main", elements: [] }],
  });
});

test.each([
  [2, { w: 0 }, "INVALID_SHAPE", "/keys/2/w"],
  [2, { h: -0.5 }, "INVALID_SHAPE", "/keys/2/h"],
  [2, { w: null }, "INVALID_SHAPE", "/keys/2/w"],
  [2, { w: undefined }, "INVALID_INPUT", "/keys/2/w"],
  [1, { id: "esc" }, "DUPLICATE_ID", "/keys/1/id"],
  [3, { w: 1 }, "INVALID_INPUT", "/keys/3/w"],
  [3, { h: null }, "INVALID_INPUT", "/keys/3/h"],
  [3, { type: "circle" }, "INVALID_INPUT", "/keys/3/type"],
  [0, { x: "0" }, "INVALID_INPUT", "/keys/0/x"],
  [0, { x: Infinity }, "INVALID_INPUT", "/keys/0/x"],
  [1, { y: NaN }, "INVALID_INPUT", "/keys/1/y"],
  [1, { label: null }, "INVALID_INPUT", "/keys/1/label"],
  [1, { "a~/b": true }, "INVALID_INPUT", "/keys/1/a~0~1b"],
] as const)(
  "reports a changed field in key %i at its compact path",
  (index, change, code, path) => {
    const keys = example.keys.map((key, i) =>
      i === index ? { ...key, ...change } : key,
    );
    expect(problems(parseCompact({ ...example, keys }))).toEqual([
      [code, path],
    ]);
  },
);

test.each([
  [null, ""],
  [{ keys: [] }, "/name"],
  [{ name: "", id: "test", keys: [] }, "/name"],
  [{ name: "A", id: "", keys: [] }, "/id"],
  [{ name: "A", keys: [], units: "u" }, "/units"],
  [{ name: "A", keys: null }, "/keys"],
  [{ name: "A", keys: [[]] }, "/keys/0"],
  [{ name: "A", keys: [{ id: "a", y: 0 }] }, "/keys/0/x"],
  ['{"name":"A","keys":[],}', ""],
  ['{"name":"A","keys":[{"id":"a","x":1e999,"y":0}]}', "/keys/0/x"],
] as const)("rejects malformed compact input %#", (input, path) => {
  expect(problems(parseCompact(input))).toEqual([["INVALID_INPUT", path]]);
});

test("checks only own fields and rejects getters without calling them", () => {
  let reads = 0;
  const key = {
    id: "x",
    x: 0,
    y: 0,
    get w() {
      reads++;
      return 1;
    },
  };
  expect(problems(parseCompact({ name: "A", keys: [key] }))).toEqual([
    ["INVALID_INPUT", "/keys/0/w"],
  ]);
  expect(reads).toBe(0);

  expect(
    problems(parseCompact(Object.create({ name: "Inherited", keys: [] }))),
  ).toEqual([["INVALID_INPUT", ""]]);
  const nullPrototype = Object.assign(Object.create(null), {
    name: "Own",
    keys: [],
  });
  expect(value(parseCompact(nullPrototype)).id).toBe("Own");
});

test("uses the compact source for UTF-8 bytes, depth and traversal budgets", () => {
  const object = { name: "A", keys: [{ id: "x", x: 0, y: 0, label: "界" }] };
  const text = JSON.stringify(object);
  const sourceLimits = { maxDepth: 3, maxNodes: 8 };
  expect(parseCompact(object, { ...sourceLimits, maxBytes: 22 }).ok).toBe(true);
  expect(
    parseCompact(text, { ...sourceLimits, maxBytes: Buffer.byteLength(text) })
      .ok,
  ).toBe(true);
  expect(problems(parseCompact(object, { maxBytes: 21 }))).toEqual([
    ["INPUT_LIMIT", "/name"],
  ]);
  expect(
    problems(parseCompact(text, { maxBytes: Buffer.byteLength(text) - 1 })),
  ).toEqual([["INPUT_LIMIT", ""]]);
  expect(problems(parseCompact(object, { maxDepth: 2 }))).toEqual([
    ["INPUT_LIMIT", "/keys/0/id"],
  ]);
  expect(problems(parseCompact(object, { maxNodes: 7 }))).toEqual([
    ["INPUT_LIMIT", "/name"],
  ]);
});

test.each([
  [{ maxLayouts: 0 }, "/keys"],
  [{ maxElements: 3 }, "/keys"],
  [{ maxElementsPerLayout: 3 }, "/keys"],
  [{ maxLegendEntries: 1 }, "/keys/1/label"],
  [{ maxLegendLength: 2 }, "/keys/0/label"],
] satisfies [Partial<ValidationLimits>, string][])(
  "reports semantic limit %j at the compact source",
  (limits, path) => {
    expect(problems(parseCompact(example, limits))).toEqual([
      ["INPUT_LIMIT", path],
    ]);
  },
);

test("bounds the key list before checking or expanding its entries", () => {
  const keys = Array.from({ length: 2_001 }, () => ({ unexpected: true }));
  expect(problems(parseCompact({ name: "A", keys }))).toEqual([
    ["INPUT_LIMIT", "/keys"],
  ]);
});

test("orders native diagnostics by compact source fields before applying the cap", () => {
  const keys = Array.from({ length: 60 }, (_, index) => ({
    id: `key-${index}`,
    x: 3,
    y: 0,
    w: 3,
    h: 3,
  }));
  const errors = problems(
    parseCompact({ name: "A", keys }, { maxCoordinate: 2 }),
  );
  expect(errors).toHaveLength(100);
  expect(errors.slice(0, 3)).toEqual([
    ["INPUT_LIMIT", "/keys/0/h"],
    ["INPUT_LIMIT", "/keys/0/w"],
    ["INPUT_LIMIT", "/keys/0/x"],
  ]);
  expect(errors.at(-1)).toEqual(["INPUT_LIMIT", "/keys/33/h"]);
});

test("points to the owning source when generated dimensions exceed the coordinate limit", () => {
  const keys = [
    { id: "a", x: 0, y: 0 },
    { id: "b", x: 0, y: 0, type: "encoder" },
  ];
  expect(
    problems(parseCompact({ name: "A", keys }, { maxCoordinate: 0.25 })),
  ).toEqual([
    ["INPUT_LIMIT", "/keys/0"],
    ["INPUT_LIMIT", "/keys/1/type"],
  ]);
});

test("keeps compact authoring outside the native parser and adapter registry", () => {
  const input = JSON.stringify(example);
  expect(parseNative(input).ok).toBe(false);
  expect(problems(parseLayout(input))).toEqual([["INVALID_INPUT", ""]]);
  expect(problems(parseLayout(input, { format: "compact" }))).toEqual([
    ["INVALID_INPUT", "/format"],
  ]);
});
