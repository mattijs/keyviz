import { describe, expect, test } from "vitest";
import type { Result } from "../../src/model/diagnostics.js";
import type { LayoutDocument, Rect, Shape } from "../../src/model/types.js";
import { validateLayout } from "../../src/model/validate-layout.js";

const rect = (x: number, y: number, w = 1, h = 1): Rect => ({ x, y, w, h });
const polygon = (...vertices: [number, number][]): Shape => ({
  type: "polygon",
  points: vertices.map(([x, y]) => ({ x, y })),
});

function board(...shapes: Shape[]): LayoutDocument {
  return {
    schemaVersion: 1,
    id: "model",
    name: "Native v1",
    units: "u",
    defaultLayout: "main",
    layouts: [
      {
        id: "main",
        elements: shapes.map((shape, index) => ({
          id: String(index),
          kind: "key",
          pose: { x: index - 1, y: -0.5 },
          shape: structuredClone(shape),
        })),
      },
    ],
  };
}

const main = "/layouts/0";
const first = `${main}/elements/0`;
const unit: Shape = { type: "rect", w: 1, h: 1 };

function errors(result: Result<unknown>) {
  expect(result.ok).toBe(false);
  return result.diagnostics.map(({ code, path, severity }) => [
    code,
    path,
    severity,
  ]);
}

describe("layout outline validation", () => {
  test.each([
    ["containment", [rect(0, 0, 3, 3), rect(1, 1)]],
    ["shared edge", [rect(0, 0), rect(1, 0)]],
    ["duplicate rectangles", [rect(0, 0), rect(0, 0)]],
    ["three overlaps", [rect(0, 0, 2, 1), rect(1, 0, 2, 2), rect(2, 1, 2, 1)]],
    ["32 rectangles", Array.from({ length: 32 }, (_, i) => rect(i, 0))],
  ])("accepts a rectangle union with %s", (_label, rects) => {
    const input = board({ type: "rect-union", rects });
    expect(validateLayout(input)).toEqual({
      ok: true,
      value: input,
      diagnostics: [],
    });
  });

  test.each([
    ["corner contact", [rect(0, 0), rect(1, 1)]],
    ["disconnected rectangles", [rect(0, 0), rect(2, 0)]],
    [
      "a four-strip ring",
      [rect(0, 0, 3, 1), rect(0, 2, 3, 1), rect(0, 1), rect(2, 1)],
    ],
    [
      "a diagonal pinch",
      [rect(1, 0, 2, 1), rect(0, 1), rect(2, 1), rect(0, 2, 3, 1)],
    ],
  ])("rejects %s in rectangle unions", (_label, rects) => {
    expect(
      errors(validateLayout(board({ type: "rect-union", rects }))),
    ).toEqual([["INVALID_SHAPE", `${first}/shape/rects`, "error"]]);
  });

  test.each([
    polygon([0, 0], [1, 0], [2, 0], [2, 2], [1, 1], [0, 2]),
    polygon([0, 0], [0, 2], [1, 1], [2, 2], [2, 0]),
  ])("accepts a simple concave polygon and preserves its order", (shape) => {
    const input = board(shape);
    expect(validateLayout(JSON.stringify(input))).toEqual({
      ok: true,
      value: input,
      diagnostics: [],
    });
  });

  test("accepts a simple polygon even when its area underflows a double", () => {
    const shape = polygon(
      [0, 0],
      [1e-200, 1e-200],
      [2e-200, 3e-200],
      [0, 2e-200],
    );
    const input = board(shape);
    expect(validateLayout(input)).toEqual({
      ok: true,
      value: input,
      diagnostics: [],
    });
  });

  test.each([
    ["self-crossing", polygon([0, 0], [2, 2], [0, 2], [2, 0], [3, 1])],
    ["repeated closing vertex", polygon([0, 0], [1, 0], [0, 1], [0, 0])],
    ["backtracking edge", polygon([0, 0], [2, 0], [1, 0], [2, 2], [0, 2])],
    [
      "vertex touching a nonadjacent edge",
      polygon([0, 0], [4, 0], [4, 2], [2, 0], [0, 2]),
    ],
    ["all vertices collinear", polygon([0, 0], [1, 0], [2, 0])],
  ])("rejects a polygon with %s", (_label, shape) => {
    expect(errors(validateLayout(board(shape)))).toEqual([
      ["INVALID_SHAPE", `${first}/shape/points`, "error"],
    ]);
  });
});

describe("layout diagnostics", () => {
  test("compares source array positions numerically and unescaped fields lexically", () => {
    const input = board(...Array<Shape>(11).fill(unit));
    const elements = input.layouts[0]!.elements;
    elements[2]!.shape = Object.assign(
      { ...unit },
      { z: 1, a: 2, "/~extra": 3 },
    );
    elements[10]!.shape = { type: "rect", w: 0, h: 1 };

    expect(errors(validateLayout(input))).toEqual([
      ["INVALID_INPUT", `${main}/elements/2/shape/~1~0extra`, "error"],
      ["INVALID_INPUT", `${main}/elements/2/shape/a`, "error"],
      ["INVALID_INPUT", `${main}/elements/2/shape/z`, "error"],
      ["INVALID_SHAPE", `${main}/elements/10/shape/w`, "error"],
    ]);
  });

  test("points missing fields and bad discriminants to their original fields", () => {
    const input = board(unit, unit);
    const elements = input.layouts[0]!.elements;
    Reflect.deleteProperty(elements[0]!.shape, "w");
    Object.assign(elements[1]!.shape, { type: "triangle" });

    expect(errors(validateLayout(input))).toEqual([
      ["INVALID_SHAPE", `${first}/shape/w`, "error"],
      ["INVALID_SHAPE", `${main}/elements/1/shape/type`, "error"],
    ]);
  });

  test("distinguishes unsupported numeric versions from a mistyped version", () => {
    expect(errors(validateLayout({ ...board(), schemaVersion: 2 }))).toEqual([
      ["UNSUPPORTED_VERSION", "/schemaVersion", "error"],
    ]);
    expect(errors(validateLayout({ ...board(), schemaVersion: "1" }))).toEqual([
      ["INVALID_INPUT", "/schemaVersion", "error"],
    ]);
  });

  test("uses the shape path for nonfinite size before running the schema", () => {
    expect(
      errors(
        validateLayout(
          board({ type: "circle", radius: Infinity, center: { x: 0, y: 0 } }),
        ),
      ),
    ).toEqual([["INVALID_SHAPE", `${first}/shape/radius`, "error"]]);
  });

  test("reports later duplicate IDs and invalid default and condition references", () => {
    const input = board(unit, unit);
    const physical = input.layouts[0]!;
    input.defaultLayout = "missing";
    physical.elements[1]!.id = physical.elements[0]!.id;
    physical.options = [
      {
        id: "space",
        label: "Space",
        default: "missing",
        choices: [
          { id: "1", label: "1" },
          { id: "1", label: "1" },
        ],
      },
      {
        id: "space",
        label: "Duplicate",
        default: "1",
        choices: [{ id: "1", label: "1" }],
      },
    ];
    physical.elements[0]!.when = { "unknown~/option": "1", space: "missing" };
    input.layouts.push({ ...physical, elements: [], options: [] });

    expect(errors(validateLayout(input))).toEqual([
      ["UNKNOWN_LAYOUT", "/defaultLayout", "error"],
      ["UNKNOWN_OPTION", `${first}/when/space`, "error"],
      ["UNKNOWN_OPTION", `${first}/when/unknown~0~1option`, "error"],
      ["DUPLICATE_ID", `${main}/elements/1/id`, "error"],
      ["DUPLICATE_ID", `${main}/options/0/choices/1/id`, "error"],
      ["UNKNOWN_OPTION", `${main}/options/0/default`, "error"],
      ["DUPLICATE_ID", `${main}/options/1/id`, "error"],
      ["DUPLICATE_ID", "/layouts/1/id", "error"],
    ]);
  });

  test("keeps matrix and position aliases distinct and permits shared inactive addresses", () => {
    const input = board(unit, unit);
    const physical = input.layouts[0]!;
    physical.options = [
      {
        id: "a",
        label: "A",
        default: "1",
        choices: [
          { id: "1", label: "1" },
          { id: "2", label: "2" },
        ],
      },
    ];
    for (const [index, element] of physical.elements.entries()) {
      element.address = { kind: "matrix", row: 0, col: 0 };
      element.position = { kind: "position", index, layout: "main" };
      element.when = { a: String(index + 1) };
    }
    expect(validateLayout(input)).toEqual({
      ok: true,
      value: input,
      diagnostics: [],
    });
  });

  test("rejects malformed or inapplicable physical addresses", () => {
    const input = board(unit, unit, unit);
    const [decal, push, key] = input.layouts[0]!.elements;
    Object.assign(decal!, {
      kind: "decal",
      address: { kind: "matrix", row: 0, col: 0 },
    });
    Object.assign(push!, {
      kind: "encoder",
      address: { kind: "position", index: 0, layout: "other" },
    });
    Object.assign(key!, {
      position: { kind: "position", index: 0, layout: "main" },
      encoder: { kind: "encoder", index: 0 },
    });

    expect(errors(validateLayout(input))).toEqual([
      ["INVALID_INPUT", `${first}/address`, "error"],
      ["INVALID_INPUT", `${main}/elements/1/address/layout`, "error"],
      ["INVALID_INPUT", `${main}/elements/2/encoder`, "error"],
      ["INVALID_INPUT", `${main}/elements/2/position`, "error"],
    ]);
  });

  test("keeps literal legend text and restricts imported colors", () => {
    const input = board(unit);
    const element = input.layouts[0]!.elements[0]!;
    element.legends = [{ text: "<L& 🧪>", anchor: "center", color: "#aBc123" }];
    expect(validateLayout(input)).toEqual({
      ok: true,
      value: input,
      diagnostics: [],
    });
    element.legends[0]!.color = "#abcdef\n";
    element.appearance = { fill: "url(example)" };
    expect(errors(validateLayout(input))).toEqual([
      ["INVALID_APPEARANCE", `${first}/appearance/fill`, "error"],
      ["INVALID_APPEARANCE", `${first}/legends/0/color`, "error"],
    ]);
  });
});

describe("layout resource limits", () => {
  test("reports oversized containers before checking malformed children", () => {
    const input = board();
    Object.assign(input.layouts[0]!, {
      elements: Array.from({ length: 2_001 }, () => ({})),
    });
    expect(errors(validateLayout(input))).toEqual([
      ["INPUT_LIMIT", `${main}/elements`, "error"],
    ]);
  });

  test("bounds the number of named layouts before checking their fields", () => {
    const input = {
      ...board(),
      layouts: Array.from({ length: 1_025 }, () => ({})),
    };
    expect(errors(validateLayout(input))).toEqual([
      ["INPUT_LIMIT", "/layouts", "error"],
    ]);
    expect(validateLayout(board(), { maxLayouts: 1 }).ok).toBe(true);
  });

  test("bounds outline and legend work before checking geometry", () => {
    const input = board(
      { type: "rect-union", rects: [rect(0, 0), rect(1, 1)] },
      polygon([0, 0], [2, 2], [0, 2], [2, 0]),
    );
    input.layouts[0]!.elements[0]!.legends = [
      { text: "🧪x", anchor: "center" },
    ];
    expect(
      errors(
        validateLayout(input, {
          maxUnionRects: 1,
          maxPolygonPoints: 3,
          maxLegendLength: 1,
        }),
      ),
    ).toEqual([
      ["INPUT_LIMIT", `${first}/legends/0/text`, "error"],
      ["INPUT_LIMIT", `${first}/shape/rects`, "error"],
      ["INPUT_LIMIT", `${main}/elements/1/shape/points`, "error"],
    ]);
  });

  test("counts per-layout and total elements independently", () => {
    const input = board(unit, unit);
    input.layouts.push({ ...input.layouts[0]!, id: "second" });
    expect(
      errors(
        validateLayout(input, { maxElementsPerLayout: 1, maxElements: 3 }),
      ),
    ).toEqual([
      ["INPUT_LIMIT", `${main}/elements`, "error"],
      ["INPUT_LIMIT", "/layouts/1/elements", "error"],
    ]);
  });

  test("bounds geometry coordinates, including negative values", () => {
    const input = board({ type: "circle", radius: 2, center: { x: -4, y: 0 } });
    expect(errors(validateLayout(input, { maxCoordinate: 3 }))).toEqual([
      ["INPUT_LIMIT", `${first}/shape/center/x`, "error"],
    ]);
  });
});
