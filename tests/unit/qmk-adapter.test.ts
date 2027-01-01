import { expect, test } from "vitest";
import { qmkAdapter } from "../../src/adapters/qmk.js";
import { parseNative } from "../../src/adapters/native.js";
import { compileScene, defaultViewState } from "../../src/core/index.js";
import { pickElement, resolveGeometry } from "../../src/geometry/index.js";
import { deepFreeze } from "../../src/model/immutable.js";
import type { AdapterOptions } from "../../src/adapters/types.js";
import type { KeymapDocument, LayoutDocument } from "../../src/model/types.js";
import pad from "../fixtures/synthetic/f01/macropad.qmk.json" with { type: "json" };
import expected from "../fixtures/synthetic/expectations.json" with { type: "json" };
import wt60 from "../fixtures/keyboards/wt60-d/qmk-keyboard.json" with { type: "json" };
import { wt60NativeReference } from "../fixtures/keyboards/wt60-d/native-reference.js";
import planck from "../fixtures/keyboards/planck-rev6/qmk-keyboard.json" with { type: "json" };
import lily58 from "../fixtures/keyboards/lily58/qmk-keyboard.json" with { type: "json" };
import zoom65 from "../fixtures/keyboards/zoom65/qmk-keyboard.json" with { type: "json" };
import macropad from "../fixtures/keyboards/adafruit-macropad/qmk-keyboard.json" with { type: "json" };

const key = { x: 0, y: 0 };
const board = (...keys: unknown[]) => ({
  layouts: { LAYOUT_demo: { layout: keys } },
});
const atKey = "/layouts/LAYOUT_demo/layout/0";

function imported(input: unknown, options?: AdapterOptions) {
  const result = qmkAdapter.parse(input, options);
  expect(result.ok, JSON.stringify(result.diagnostics)).toBe(true);
  if (!result.ok) throw new Error("Expected a QMK document.");
  return result;
}

function failure(
  input: unknown,
  path: string,
  code = "INVALID_INPUT",
  options?: AdapterOptions,
) {
  const result = qmkAdapter.parse(input, options);
  expect(result).not.toHaveProperty("value");
  expect(result.ok).toBe(false);
  expect(result.diagnostics).toContainEqual(
    expect.objectContaining({ path, code, severity: "error" }),
  );
}

function selected(document: LayoutDocument) {
  return document.layouts.find(({ id }) => id === document.defaultLayout)!;
}

test("qmkAdapter expands F01 against the independent pad expectations, not native element IDs", () => {
  const { f01 } = expected;
  const { value, diagnostics } = imported(deepFreeze(pad), {
    sourceName: "macropad.qmk.json",
    layoutId: "pad-reference",
    defaultLayout: "LAYOUT_pad",
  });
  expect(diagnostics).toEqual([]);
  expect(value).toMatchObject({
    schemaVersion: 1,
    units: "u",
    name: "macropad.qmk.json",
    id: "pad-reference",
    meta: { source: "macropad.qmk.json" },
  });
  const { elements } = selected(value);
  expect(elements).toHaveLength(6);
  expect(elements.map(({ id }) => id)).toEqual([
    "m0-0",
    "m0-1",
    "m0-2",
    "m1-0",
    "m1-1",
    "m1-2",
  ]);
  const geometry = resolveGeometry(elements);
  const [minX, minY, maxX, maxY] = f01.contentBounds;
  expect(geometry.contentBounds).toEqual({ minX, minY, maxX, maxY });
  for (const [index, element] of elements.entries()) {
    const [x, y] = f01.worldOrigins[index]!;
    const [row, col] = f01.matrix[index]!;
    expect(element).toMatchObject({
      kind: "key",
      pose: { x, y },
      shape: { type: "rect", w: 1, h: 1 },
      address: { kind: "matrix", row, col },
      position: { kind: "position", index, layout: "LAYOUT_pad" },
      source: { index, path: `/layouts/LAYOUT_pad/layout/${index}` },
      legends: [{ text: f01.defaultLegends.qmk[index], anchor: "center" }],
    });
    expect(
      pickElement(geometry.elements, { x: x! + 0.5, y: y! + 0.5 })?.id,
    ).toBe(element.id);
  }
  expect(pickElement(geometry.elements, { x: 3.125, y: 1.5 })).toBeNull();
  expect(parseNative(JSON.stringify(value))).toEqual({
    ok: true,
    value,
    diagnostics: [],
  });
});

test.each([
  ["ansi", 61],
  ["iso", 62],
] as const)(
  "qmkAdapter matches independent WT60-D %s positions and retains source order",
  (variant, count) => {
    const { value } = imported(wt60, { defaultLayout: `LAYOUT_60_${variant}` });
    expect(value.layouts).toHaveLength(10);
    const reference = wt60NativeReference(variant).layouts[0]!.elements;
    const order = reference.map(({ address }) => address);
    if (variant === "iso") order.splice(40, 0, ...order.splice(27, 1));
    const { elements } = selected(value);
    expect(elements).toHaveLength(count);
    expect(elements.map(({ address }) => address)).toEqual(order);
    for (const [index, element] of elements.entries()) {
      const native = reference.find(
        ({ address }) =>
          address?.kind === "matrix" &&
          element.address?.kind === "matrix" &&
          address.row === element.address.row &&
          address.col === element.address.col,
      )!;
      expect(element.pose).toEqual(native.pose);
      expect(element.legends?.map(({ text }) => text)).toEqual(
        native.legends?.map(({ text }) => text),
      );
      expect(element.shape).toEqual(
        variant === "iso" && native.id === "enter"
          ? { type: "rect", w: 1.25, h: 2 }
          : native.shape,
      );
      expect(element.position).toEqual({
        kind: "position",
        index,
        layout: value.defaultLayout,
      });
    }
    const geometry = resolveGeometry(elements);
    expect(geometry.contentBounds).toEqual({
      minX: 0,
      minY: 0,
      maxX: 15,
      maxY: 5,
    });
    if (variant === "iso") {
      expect(pickElement(geometry.elements, { x: 13.625, y: 1.5 })).toBeNull();
      expect(pickElement(geometry.elements, { x: 13.625, y: 2.5 })?.id).toBe(
        "m2-12",
      );
      expect(pickElement(geometry.elements, { x: 14.375, y: 2.5 })?.id).toBe(
        "m1-13",
      );
      expect(pickElement(geometry.elements, { x: 15.125, y: 1.5 })).toBeNull();
    }
  },
);

test("qmkAdapter resolves Planck aliases to canonical names and does not infer legends from matrix", () => {
  const options = { defaultLayout: "LAYOUT_planck_mit" };
  const { value, diagnostics } = imported(planck, options);
  expect(
    diagnostics.map(({ code, severity, path }) => [code, severity, path]),
  ).toEqual(
    [
      "board",
      "bootloader",
      "community_layouts",
      "diode_direction",
      "dip_switch",
      "encoder",
      "features",
      "maintainer",
      "manufacturer",
      "matrix_pins",
      "processor",
      "rgb_matrix",
      "rgblight",
      "url",
      "usb",
      "ws2812",
    ].map((field) => ["UNSUPPORTED_QMK_METADATA", "warning", `/${field}`]),
  );
  expect(value.id).toBe("Planck");
  expect(value.defaultLayout).toBe("LAYOUT_planck_1x2uC");
  expect(
    value.layouts.map(({ id, elements }) => [id, elements.length]),
  ).toEqual([
    ["LAYOUT_ortho_4x12", 48],
    ["LAYOUT_planck_1x2uC", 47],
    ["LAYOUT_planck_1x2uL", 47],
    ["LAYOUT_planck_1x2uR", 47],
    ["LAYOUT_planck_2x2u", 46],
  ]);
  const { elements } = selected(value);
  expect(elements[41]).toMatchObject({
    id: "m7-0",
    pose: { x: 5, y: 3 },
    shape: { type: "rect", w: 2, h: 1 },
  });
  expect(elements[41]).not.toHaveProperty("legends");
  expect(value.layouts[0]!.elements[42]!.id).toBe("m7-0");
  expect(value.layouts[0]!.elements[42]!.position).toEqual({
    kind: "position",
    index: 42,
    layout: "LAYOUT_ortho_4x12",
  });
  const fallback = imported(planck);
  expect(fallback.value.defaultLayout).toBe("LAYOUT_ortho_4x12");
  expect(fallback.diagnostics).toEqual([
    ...diagnostics.slice(0, 7),
    expect.objectContaining({
      code: "DEFAULT_LAYOUT",
      path: "/layouts",
      severity: "warning",
      message: expect.stringContaining("LAYOUT_ortho_4x12"),
    }),
    ...diagnostics.slice(7),
  ]);
});

test("qmkAdapter leaves Lily58 thumbs and board-level encoder metadata as sourced rectangles", () => {
  const { value, diagnostics } = imported(lily58, { defaultLayout: "LAYOUT" });
  expect(diagnostics).toContainEqual(
    expect.objectContaining({
      code: "UNSUPPORTED_QMK_METADATA",
      path: "/split",
      severity: "warning",
    }),
  );
  expect(imported(lily58).value.defaultLayout).toBe("LAYOUT");
  expect(imported(lily58).diagnostics).toEqual(diagnostics);
  const { elements } = selected(value);
  expect(elements).toHaveLength(58);
  expect(elements[53]).toMatchObject({
    id: "m4-4",
    pose: { x: 6, y: 4.25 },
    shape: { type: "rect", w: 1, h: 1.5 },
  });
  expect(elements[54]!.pose).toEqual({ x: 9.5, y: 4.25 });
  expect(resolveGeometry(elements).contentBounds).toEqual({
    minX: 0,
    minY: 0,
    maxX: 16.5,
    maxY: 5.75,
  });
  for (const [input, defaultLayout, index, id, count] of [
    [zoom65, "LAYOUT_65_ansi_blocker", 14, "m0-14", 67],
    [macropad, "LAYOUT", 0, "m0-2", 13],
  ] as const) {
    const importedBoard = imported(input, { defaultLayout });
    expect(importedBoard.diagnostics).toContainEqual(
      expect.objectContaining({
        code: "UNSUPPORTED_QMK_METADATA",
        path: "/encoder",
        severity: "warning",
        message: expect.stringContaining("turn"),
      }),
    );
    const { elements } = selected(importedBoard.value);
    expect(elements).toHaveLength(count);
    expect(elements[index]).toMatchObject({
      id,
      kind: "key",
      shape: { type: "rect", w: 1, h: 1 },
    });
    expect(elements[index]).not.toHaveProperty("encoder");
    expect(elements.every(({ kind }) => kind === "key")).toBe(true);
  }
});

test("qmkAdapter preserves escaped QMK API provenance, absent defaults, literal labels and explicit rotation", () => {
  const input = {
    last_updated: "sample date",
    keyboards: {
      "sample/board~rev": {
        keyboard_name: "Sample board",
        keyboard_folder: "canonical/board",
        layouts: {
          "Z/default~": {
            c_macro: true,
            json_layout: true,
            layout: [
              { x: 2, y: 1, w: 1.5, r: 90, rx: 1, ry: 1, label: "<b>Esc</b>" },
              {
                x: -1.5,
                y: -0.25,
                h: 1.5,
                r: 0,
                rx: 0,
                ry: 0,
                matrix: [0, 1],
                label: "",
                hand: "L",
              },
              { x: 5, y: 0 },
            ],
          },
          A: { layout: [key] },
        },
      },
    },
  };
  const original = structuredClone(input);
  const { value, diagnostics } = imported(input, {
    sourceName: "local/info.json",
  });
  expect(value).toMatchObject({
    id: "sample/board~rev",
    name: "Sample board",
    defaultLayout: "Z/default~",
    meta: { source: "local/info.json" },
  });
  expect(value.layouts.map(({ id }) => id)).toEqual(["Z/default~", "A"]);
  expect(diagnostics).toEqual([
    expect.objectContaining({
      code: "DEFAULT_LAYOUT",
      path: "/keyboards/sample~1board~0rev/layouts",
    }),
  ]);
  const { elements } = selected(value);
  expect(elements).toEqual([
    {
      id: "p0",
      kind: "key",
      pose: { x: 2, y: 1, angle: 90, pivot: { x: 1, y: 1 } },
      shape: { type: "rect", w: 1.5, h: 1 },
      address: { kind: "position", index: 0, layout: "Z/default~" },
      legends: [{ text: "<b>Esc</b>", anchor: "center" }],
      source: {
        index: 0,
        path: "/keyboards/sample~1board~0rev/layouts/Z~1default~0/layout/0",
      },
    },
    {
      id: "m0-1",
      kind: "key",
      pose: { x: -1.5, y: -0.25, angle: 0, pivot: { x: 0, y: 0 } },
      shape: { type: "rect", w: 1, h: 1.5 },
      address: { kind: "matrix", row: 0, col: 1 },
      position: { kind: "position", index: 1, layout: "Z/default~" },
      legends: [{ text: "", anchor: "center" }],
      source: {
        index: 1,
        path: "/keyboards/sample~1board~0rev/layouts/Z~1default~0/layout/1",
      },
    },
    {
      id: "p2",
      kind: "key",
      pose: { x: 5, y: 0 },
      shape: { type: "rect", w: 1, h: 1 },
      address: { kind: "position", index: 2, layout: "Z/default~" },
      source: {
        index: 2,
        path: "/keyboards/sample~1board~0rev/layouts/Z~1default~0/layout/2",
      },
    },
  ]);
  const geometry = resolveGeometry(elements);
  expect(geometry.elements[0]!.worldBounds).toEqual({
    minX: 0,
    minY: 2,
    maxX: 1,
    maxY: 3.5,
  });
  expect(pickElement(geometry.elements, { x: 0.5, y: 2.75 })?.id).toBe("p0");
  expect(pickElement(geometry.elements, { x: 2.75, y: 1.5 })).toBeNull();
  expect(input).toEqual(original);
  elements[1]!.pose.x = 0;
  expect(input).toEqual(original);
  expect(
    imported({
      ...board(key),
      keyboard_name: "Model",
      keyboard_folder: "model/rev",
    }).value,
  ).toMatchObject({ id: "model/rev", name: "Model" });
  expect(imported(board(key)).value).toMatchObject({
    id: "qmk",
    name: "QMK keyboard",
  });
});

test("qmkAdapter preserves duplicate electrical addresses for geometry and positional binding only", () => {
  const source = board(
    { ...key, matrix: [2, 3] },
    { x: 1, y: 0 },
    { x: 2, y: 0, matrix: [2, 3] },
  );
  const { value, diagnostics } = imported(source);
  expect(diagnostics).toEqual([
    expect.objectContaining({
      code: "DUPLICATE_ADDRESS",
      path: "/layouts/LAYOUT_demo/layout/2/matrix",
      severity: "warning",
    }),
  ]);
  expect(selected(value).elements.map(({ id }) => id)).toEqual([
    "m2-3-0",
    "p1",
    "m2-3-2",
  ]);
  const state = defaultViewState(value);
  expect(compileScene({ layout: value, state }).elements).toHaveLength(3);
  const map: KeymapDocument = {
    schemaVersion: 1,
    layoutId: value.id,
    layers: [
      {
        id: "base",
        name: "Base",
        bindings: [{ target: { kind: "matrix", row: 2, col: 3 }, tap: "Esc" }],
      },
    ],
  };
  expect(() =>
    compileScene({
      layout: value,
      state: { ...state, layer: "base" },
      keymap: map,
    }),
  ).toThrow(expect.objectContaining({ code: "AMBIGUOUS_TARGET" }));
  const byIndex: KeymapDocument = {
    ...map,
    layers: [
      {
        id: "base",
        name: "Base",
        bindings: [
          {
            target: { kind: "position", layout: "LAYOUT_demo", index: 2 },
            tap: "Tab",
          },
        ],
      },
    ],
  };
  const scene = compileScene({
    layout: value,
    state: { ...state, layer: "base" },
    keymap: byIndex,
  });
  expect(scene.elements.find(({ id }) => id === "m2-3-2")?.legends).toEqual([
    expect.objectContaining({ text: "Tab" }),
  ]);
});

test.each([
  ["x", "0", "/x"],
  ["y", null, "/y"],
  ["label", 5, "/label"],
  ["x", Infinity, "/x"],
  ["r", "90", "/r"],
  ["rx", null, "/rx"],
  ["matrix", null, "/matrix"],
  ["matrix", [1], "/matrix"],
  ["matrix", [0, 1, 2], "/matrix"],
  ["matrix", [-1, 1], "/matrix/0"],
  ["matrix", [0, 1.5], "/matrix/1"],
  ["matrix", [0, Number.MAX_SAFE_INTEGER + 1], "/matrix/1"],
] as const)(
  "qmkAdapter rejects invalid %s=%j at its source field",
  (field, value, path) => {
    failure(board({ ...key, [field]: value }), atKey + path);
  },
);

test.each([
  ["w", 0],
  ["h", -1],
  ["w", null],
  ["h", "1"],
] as const)(
  "qmkAdapter does not default a supplied invalid %s=%j",
  (field, value) => {
    failure(
      board({ ...key, [field]: value }),
      `${atKey}/${field}`,
      "INVALID_SHAPE",
    );
  },
);

test("qmkAdapter rejects unresolved, unsupported or ambiguous physical data without partial output", () => {
  failure({ keyboard_name: "Unresolved" }, "/layouts");
  failure({ layouts: {} }, "/layouts");
  failure({ layouts: { LAYOUT_demo: {} } }, "/layouts/LAYOUT_demo/layout");
  failure(board(), "/layouts/LAYOUT_demo/layout");
  failure(
    {
      keyboards: {
        sample: {
          layouts: {
            LAYOUT_demo: { layout: [key], c_macro: true, json_layout: false },
          },
        },
      },
    },
    "/keyboards/sample/layouts/LAYOUT_demo/json_layout",
  );
  failure(board(null), atKey);
  failure(board({ x: 0 }), `${atKey}/y`);
  failure(board({ ...key, r: 90 }), `${atKey}/rx`);
  failure(board({ ...key, r: -90, rx: 1 }), `${atKey}/ry`);
  failure(board({ ...key, rx: 0, ry: 0 }), `${atKey}/r`);
  failure(board({ ...key, w2: 1 }), `${atKey}/w2`, "UNSUPPORTED_QMK_FIELD");
  failure(
    board({ ...key, encoder: 0 }),
    `${atKey}/encoder`,
    "UNSUPPORTED_QMK_FIELD",
  );
  failure(
    { layouts: { LAYOUT_demo: { layout: [key], rotation: 15 } } },
    "/layouts/LAYOUT_demo/rotation",
    "UNSUPPORTED_QMK_FIELD",
  );
  failure(
    {
      layouts: {
        ...board(key).layouts,
        LAYOUT_bad: { layout: [{ ...key, x2: 1 }] },
      },
    },
    "/layouts/LAYOUT_bad/layout/0/x2",
    "UNSUPPORTED_QMK_FIELD",
    { defaultLayout: "LAYOUT_demo" },
  );
  failure(
    { keyboards: { first: board(key), second: board(key) } },
    "/keyboards",
  );
  failure({ keyboards: {} }, "/keyboards");
  failure({ ...board(key), keyboards: { first: board(key) } }, "/keyboards");
  failure({ payload: board(key) }, "/layouts");
  failure(
    { keyboards: { "bad/~rev": board({ ...key, h: 0 }) } },
    "/keyboards/bad~1~0rev/layouts/LAYOUT_demo/layout/0/h",
    "INVALID_SHAPE",
  );
});

test("qmkAdapter rejects unknown option names and malformed aliases", () => {
  failure(board(key), "/defaultLayout", "UNKNOWN_LAYOUT", {
    defaultLayout: "missing",
  });
  failure(board(key), "/defaultLayout", "INVALID_INPUT", { defaultLayout: "" });
  failure(board(key), "/layoutId", "INVALID_INPUT", { layoutId: "" });
  failure(board(key), "/sourceName", "INVALID_INPUT", { sourceName: "\u0000" });
  failure({ ...board(key), keyboard_name: 0 }, "/keyboard_name");
  failure({ ...board(key), layout_aliases: [] }, "/layout_aliases");
  failure(
    { ...board(key), layout_aliases: { bad: "missing" } },
    "/layout_aliases/bad",
    "UNKNOWN_LAYOUT",
  );
  failure(
    {
      ...board(key),
      layout_aliases: { alias: "another", another: "LAYOUT_demo" },
    },
    "/layout_aliases/alias",
    "UNKNOWN_LAYOUT",
  );
  failure(
    { ...board(key), layout_aliases: { LAYOUT_demo: "LAYOUT_demo" } },
    "/layout_aliases/LAYOUT_demo",
  );
});

test("qmkAdapter applies input and normalization limits at original source paths", () => {
  failure(board(key), "/layouts", "INPUT_LIMIT", { limits: { maxLayouts: 0 } });
  failure(board(null, null), "/layouts/LAYOUT_demo/layout", "INPUT_LIMIT", {
    limits: { maxElementsPerLayout: 1 },
  });
  failure(
    { layouts: { ...board(key).layouts, second: { layout: [key] } } },
    "/layouts/second/layout",
    "INPUT_LIMIT",
    { limits: { maxElements: 1 } },
  );
  failure(board({ x: 10_001, y: 0 }), `${atKey}/x`, "INPUT_LIMIT");
  failure(
    board({ ...key, r: 90, rx: 0, ry: 10_001 }),
    `${atKey}/ry`,
    "INPUT_LIMIT",
  );
  failure(board({ ...key, label: "🔑🔑" }), `${atKey}/label`, "INPUT_LIMIT", {
    limits: { maxLegendLength: 1 },
  });
  failure(board({ ...key, label: "" }), `${atKey}/label`, "INPUT_LIMIT", {
    limits: { maxLegendEntries: 0 },
  });
  expect(
    imported(board({ ...key, label: "🔑" }), { limits: { maxLegendLength: 1 } })
      .diagnostics,
  ).toEqual([]);
  failure(board(key), "/layouts", "INPUT_LIMIT", { limits: { maxNodes: 2 } });
  failure(board(key), "/layouts", "INPUT_LIMIT", { limits: { maxDepth: 0 } });
  failure(board(key), "", "INPUT_LIMIT", { limits: { maxBytes: 0 } });
  expect(
    qmkAdapter.parse(board(...Array.from({ length: 130 }, () => null)))
      .diagnostics,
  ).toHaveLength(100);
});

test("qmkAdapter keeps diagnostics numeric by source index, then lexical by field", () => {
  const keys = Array.from({ length: 11 }, () => key);
  const result = qmkAdapter.parse(board(...keys, { x: "bad", y: false }));
  expect(result.diagnostics.map(({ path }) => path)).toEqual([
    "/layouts/LAYOUT_demo/layout/11/x",
    "/layouts/LAYOUT_demo/layout/11/y",
  ]);
  const mixed = qmkAdapter.parse(
    board(
      ...Array.from({ length: 11 }, (_, i) =>
        i === 2 || i === 10 ? { ...key, w: 0 } : key,
      ),
    ),
  );
  expect(mixed.diagnostics.map(({ path }) => path)).toEqual([
    "/layouts/LAYOUT_demo/layout/2/w",
    "/layouts/LAYOUT_demo/layout/10/w",
  ]);
});

test("qmkAdapter rejects unsafe input without evaluating accessors", () => {
  let reads = 0;
  const accessor = () => {
    reads++;
    return [key];
  };
  const input = {
    layouts: {
      LAYOUT_demo: Object.defineProperty({}, "layout", {
        enumerable: true,
        get: accessor,
      }),
    },
  };
  failure(input, "/layouts/LAYOUT_demo/layout");
  failure(board(Object.create({ x: 0, y: 0 })), atKey);
  failure(board({ ...key, label: "\ud800" }), `${atKey}/label`);
  failure(
    { ...board(key), extra: JSON.parse('{"__proto__":{}}') },
    "/extra/__proto__",
  );
  failure(
    board(JSON.parse('{"constructor":{},"x":0,"y":0}')),
    `${atKey}/constructor`,
  );
  const cyclic: Record<string, unknown> = {};
  cyclic.self = cyclic;
  failure(board(cyclic), `${atKey}/self`);
  failure(JSON.stringify(board(key)), "");
  expect(qmkAdapter.detect(input)).toBe("possible");
  expect(
    qmkAdapter.detect(Object.defineProperty({}, "layouts", { get: accessor })),
  ).toBe("no");
  expect(reads).toBe(0);
});

test("qmkAdapter rejects logical layers even with physical layouts at the root or inside an API envelope", () => {
  const mixed = { ...board(key), layers: [["KC_NO"]] };
  for (const [input, path] of [
    [
      { keyboard: "sample", layout: "LAYOUT_demo", layers: [["KC_NO"]] },
      "/layers",
    ],
    [mixed, "/layers"],
    [{ layers: [], keyboards: { sample: board(key) } }, "/layers"],
    [{ keyboards: { "board/~rev": mixed } }, "/keyboards/board~1~0rev/layers"],
  ] as const) {
    expect(qmkAdapter.detect(input)).toBe("no");
    failure(input, path);
  }
});

test("qmkAdapter warns once at each ignored metadata field, with escaped source pointers and a bounded count", () => {
  const source = {
    "outer~note": "opaque",
    last_updated: "ignored API timestamp",
    keyboards: {
      "board/rev": {
        ...board(key),
        "z/style~default": { nested: [1, 2] },
        encoder: { rotary: [{ pin_a: "A", pin_b: "B" }] },
      },
    },
  };
  const { value, diagnostics } = imported(deepFreeze(source));
  expect(
    diagnostics.map(({ code, severity, path }) => [code, severity, path]),
  ).toEqual([
    ["UNSUPPORTED_QMK_METADATA", "warning", "/keyboards/board~1rev/encoder"],
    [
      "UNSUPPORTED_QMK_METADATA",
      "warning",
      "/keyboards/board~1rev/z~1style~0default",
    ],
    ["UNSUPPORTED_QMK_METADATA", "warning", "/outer~0note"],
  ]);
  expect(value).not.toHaveProperty("encoder");
  expect(value).not.toHaveProperty("outer~note");
  const extra = Object.fromEntries(
    Array.from({ length: 125 }, (_, i) => [
      `extra-${String(i).padStart(3, "0")}`,
      i,
    ]).reverse(),
  );
  const bounded = imported({ ...board(key), ...extra });
  expect(bounded.diagnostics).toHaveLength(100);
  expect(bounded.diagnostics[0]?.path).toBe("/extra-000");
  expect(bounded.diagnostics[99]?.path).toBe("/extra-099");
});

test("qmkAdapter parses null-prototype input using only named own data fields", () => {
  const nullRecord = (value: object) =>
    Object.assign(Object.create(null) as object, value);
  const data = nullRecord({
    layouts: nullRecord({
      toString: nullRecord({ layout: [nullRecord(key)] }),
    }),
  });
  expect(qmkAdapter.detect(data)).toBe("match");
  expect(imported(data).value.defaultLayout).toBe("toString");
});

test("qmkAdapter detects only structural resolved or recognizable QMK candidates", () => {
  expect(qmkAdapter.id).toBe("qmk");
  for (const input of [pad, planck, { keyboards: { "board/rev": board(key) } }])
    expect(qmkAdapter.detect(input)).toBe("match");
  for (const input of [
    { keyboard_name: "Incomplete" },
    { layouts: { LAYOUT_demo: {} } },
    { keyboards: { "board/rev": {} } },
  ])
    expect(qmkAdapter.detect(input)).toBe("possible");
  for (const input of [
    {},
    [["Esc"]],
    { layouts: [] },
    { layouts: { keymap: [["0,0"]] } },
    { keyboard: "sample", layout: "LAYOUT_demo", layers: [["KC_NO"]] },
    { payload: board(key) },
    JSON.stringify(pad),
  ])
    expect(qmkAdapter.detect(input)).toBe("no");
});
