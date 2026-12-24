import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import {
  validateKeymapStructure,
  validateLayoutStructure,
} from "../../src/model/structure.js";
import { keymap, layout, shapes } from "./native-structure.types.js";

function readExample(filename: string): unknown {
  return JSON.parse(
    readFileSync(
      new URL(`../../docs/examples/${filename}`, import.meta.url),
      "utf8",
    ),
  );
}

function withShape(shape: unknown) {
  return {
    ...layout,
    layouts: [
      { id: "main", elements: [{ ...layout.layouts[0]!.elements[0], shape }] },
    ],
  };
}

describe("native v1 layout structure", () => {
  test("accepts and preserves JSON data with all four shapes", () => {
    const text = JSON.stringify(layout);
    const input: unknown = JSON.parse(text);

    if (!validateLayoutStructure(input)) {
      throw new Error(JSON.stringify(validateLayoutStructure.errors));
    }

    expect(input.layouts[0]?.elements.map(({ shape }) => shape)).toEqual(
      shapes,
    );
    expect(JSON.stringify(input)).toBe(text);
    expect(validateLayoutStructure(readExample("layout.json"))).toBe(true);
    expect(
      validateLayoutStructure({
        ...layout,
        layouts: [{ id: "main", elements: [] }],
      }),
    ).toBe(true);
  });

  test.each([
    ["empty position", withShape({ type: "circle", center: {}, radius: 1 })],
    ["nonfinite size", withShape({ type: "rect", w: 1, h: Infinity })],
    ["zero size", withShape({ type: "rect", w: 0, h: 1 })],
    ["coercible size", withShape({ type: "rect", w: "1", h: 1 })],
    ["empty union", withShape({ type: "rect-union", rects: [] })],
    [
      "too few points",
      withShape({ type: "polygon", points: [{ x: 0, y: 0 }] }),
    ],
    ["unknown shape", withShape({ type: "arc", w: 1, h: 1 })],
    ["mixed shapes", withShape({ type: "rect", w: 1, h: 1, radius: 1 })],
    ["numeric-looking units", { ...layout, units: 1 }],
    ["unknown version", { ...layout, schemaVersion: 2 }],
    ["empty layouts", { ...layout, layouts: [] }],
    ["unknown meta field", { ...layout, meta: { uri: "example" } }],
    ["empty document ID", { ...layout, id: "" }],
  ])("rejects %s without changing its input", (_label, input) => {
    const before = structuredClone(input);
    expect(validateLayoutStructure(input)).toBe(false);
    expect(validateLayoutStructure.errors?.length).toBeGreaterThan(0);
    expect(input).toEqual(before);
  });
});

describe("native v1 keymap structure", () => {
  test("accepts all four target kinds and round-trips the document", () => {
    const text = JSON.stringify(keymap);
    const input: unknown = JSON.parse(text);

    if (!validateKeymapStructure(input)) {
      throw new Error(JSON.stringify(validateKeymapStructure.errors));
    }

    expect(input.layers[0]?.bindings.map(({ target }) => target.kind)).toEqual([
      "element",
      "matrix",
      "position",
      "encoder",
    ]);
    expect(JSON.stringify(input)).toBe(text);
    expect(validateKeymapStructure(readExample("keymap.json"))).toBe(true);
    expect(validateKeymapStructure.errors).toBeNull();
  });

  test.each([
    ["negative matrix coordinate", { kind: "matrix", row: -1, col: 0 }],
    ["fractional encoder index", { kind: "encoder", index: 1.5 }],
    [
      "nonfinite position index",
      { kind: "position", index: Infinity, layout: "main" },
    ],
    [
      "wrong target properties",
      { kind: "element", id: "0", layout: "main", index: 0 },
    ],
  ])("rejects %s", (_label, target) => {
    const input = {
      ...keymap,
      layers: [{ id: "base", name: "Base", bindings: [{ target, tap: "A" }] }],
    };

    expect(validateKeymapStructure(input)).toBe(false);
    expect(validateKeymapStructure.errors?.length).toBeGreaterThan(0);
  });

  test("requires a version and a layer, and rejects other root fields", () => {
    expect(
      validateKeymapStructure({ layoutId: "model", layers: keymap.layers }),
    ).toBe(false);
    expect(validateKeymapStructure({ ...keymap, schemaVersion: "1" })).toBe(
      false,
    );
    expect(validateKeymapStructure({ ...keymap, layers: [] })).toBe(false);
    expect(validateKeymapStructure({ ...keymap, unknown: true })).toBe(false);
    expect(validateKeymapStructure(layout)).toBe(false);
    expect(validateLayoutStructure(keymap)).toBe(false);
  });
});
