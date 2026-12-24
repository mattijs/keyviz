import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { indexBindings, resolveBindings } from "../../src/model/bindings.js";
import type { Result } from "../../src/model/diagnostics.js";
import type {
  Binding,
  BindingTarget,
  KeymapDocument,
  LayoutDocument,
} from "../../src/model/types.js";
import { validateKeymap } from "../../src/model/validate-keymap.js";
import { validateLayout } from "../../src/model/validate-layout.js";

const layoutPath = "docs/examples/layout.json";
const keymapPath = "docs/examples/keymap.json";
const sonsei = "tests/fixtures/keyboards/sonsei";
const atBinding = (binding: number, layer = 0) =>
  `/layers/${layer}/bindings/${binding}`;

function value<T>(result: Result<T>): T {
  if (!result.ok) throw new Error(JSON.stringify(result.diagnostics));
  return result.value;
}

function diagnosticFields(result: Result<unknown>) {
  return result.diagnostics.map(({ code, path, severity }) => [
    code,
    path,
    severity,
  ]);
}

function errors(result: Result<unknown>) {
  expect(result.ok).toBe(false);
  return diagnosticFields(result);
}

function pair() {
  const layout = value(validateLayout(readFileSync(layoutPath, "utf8")));
  const keymap = value(
    validateKeymap(readFileSync(keymapPath, "utf8"), layout),
  );
  return { layout, keymap, elements: layout.layouts[0]!.elements };
}

const one = new Set(["k1", "k2", "space", "encoder-0"]);
const split = new Set(["k1", "k2", "space-left", "space-right", "encoder-0"]);
const matrix = (row: number, col: number): BindingTarget => ({
  kind: "matrix",
  row,
  col,
});
const element = (id: string, layout = "demo"): BindingTarget => ({
  kind: "element",
  layout,
  id,
});
const position = (index: number, layout = "demo"): BindingTarget => ({
  kind: "position",
  layout,
  index,
});
const turn: BindingTarget = { kind: "encoder", index: 0 };

function only(layout: LayoutDocument, ...bindings: Binding[]): KeymapDocument {
  return {
    schemaVersion: 1,
    layoutId: layout.id,
    layers: [{ id: "0", name: "One layer", bindings }],
  };
}

describe("document-wide keymap validation", () => {
  test("rejects an undeclared switch in any layer", () => {
    const { layout, keymap } = pair();
    keymap.layers[1]!.bindings[3]!.target = matrix(1, 99);
    expect(errors(validateKeymap(keymap, layout))).toEqual([
      ["UNKNOWN_TARGET", `${atBinding(3, 1)}/target`, "error"],
    ]);
  });

  test("rejects duplicate layers and duplicate identical dormant targets", () => {
    const { layout, keymap } = pair();
    keymap.layers[1]!.id = "base";
    keymap.layers[0]!.bindings.push({ target: matrix(1, 1), tap: "Other" });
    expect(errors(validateKeymap(keymap, layout))).toEqual([
      ["DUPLICATE_BINDING", `${atBinding(5)}/target`, "error"],
      ["DUPLICATE_ID", "/layers/1/id", "error"],
    ]);
  });

  test("checks document identity and explicit target qualifications", () => {
    const { layout } = pair();
    const map = only(layout, { target: element("k1", "Demo"), tap: "Text" });
    expect(errors(validateKeymap(map, layout))).toEqual([
      ["UNKNOWN_TARGET", `${atBinding(0)}/target`, "error"],
    ]);
    expect(
      errors(validateKeymap({ ...map, layoutId: "demo" }, layout)),
    ).toEqual([["INCOMPATIBLE_KEYMAP", "/layoutId", "error"]]);
  });

  test("only explicit addresses confer positional targets, even on a matrix key", () => {
    const { layout, elements } = pair();
    elements[0]!.source = { index: 56 };
    const map = only(layout, { target: position(56), tap: "56" });
    expect(errors(validateKeymap(map, layout))).toEqual([
      ["UNKNOWN_TARGET", `${atBinding(0)}/target`, "error"],
    ]);
    elements[0]!.position = { kind: "position", index: 56, layout: "demo" };
    expect(validateKeymap(map, layout).ok).toBe(true);
    map.layers[0]!.bindings[0]!.target = position(0);
    expect(errors(validateKeymap(map, layout))).toEqual([
      ["UNKNOWN_TARGET", `${atBinding(0)}/target`, "error"],
    ]);
  });

  test("rejects malformed or oversized keymaps before resolving targets", () => {
    const { layout } = pair();
    expect(errors(validateKeymap("{", layout))).toEqual([
      ["INVALID_INPUT", "", "error"],
    ]);
    expect(
      errors(validateKeymap({ ...only(layout), layers: [] }, layout)),
    ).toEqual([["INVALID_INPUT", "/layers", "error"]]);
    expect(
      errors(
        validateKeymap(
          { ...only(layout), layers: Array.from({ length: 129 }, () => ({})) },
          layout,
        ),
      ),
    ).toEqual([["INPUT_LIMIT", "/layers", "error"]]);
    expect(
      errors(
        validateKeymap(
          { ...only(layout), layers: [{ bindings: [{}, {}] }] },
          layout,
          { maxBindings: 1 },
        ),
      ),
    ).toEqual([["INPUT_LIMIT", "/layers/0/bindings", "error"]]);
    expect(
      errors(
        validateKeymap(
          only(layout, {
            target: matrix(0, Number.MAX_SAFE_INTEGER + 1),
            tap: "text",
          }),
          layout,
        ),
      ),
    ).toEqual([["INVALID_INPUT", `${atBinding(0)}/target/col`, "error"]]);
  });

  test("applies the same legend limits and color grammar as the layout", () => {
    const { layout } = pair();
    const input = only(layout, {
      target: matrix(0, 0),
      legends: [{ anchor: "center", text: "🧪x", color: "red" }],
    });
    expect(
      errors(validateKeymap(input, layout, { maxLegendEntries: 0 })),
    ).toEqual([["INPUT_LIMIT", `${atBinding(0)}/legends`, "error"]]);
    expect(
      errors(validateKeymap(input, layout, { maxLegendLength: 1 })),
    ).toEqual([["INPUT_LIMIT", `${atBinding(0)}/legends/0/text`, "error"]]);
    expect(
      errors(validateKeymap(input, layout, { maxLegendLength: 2 })),
    ).toEqual([
      ["INVALID_APPEARANCE", `${atBinding(0)}/legends/0/color`, "error"],
    ]);
  });
});

describe("keymap attachment and active resolution", () => {
  test("keeps dormant bindings and resolves both spacebar variants independently", () => {
    const { layout, keymap } = pair();
    const index = indexBindings(layout);
    const single = value(resolveBindings(index, "demo", one, keymap));
    const dual = value(resolveBindings(index, "demo", split, keymap));
    expect(single.get("base")?.get("space")?.press?.tap).toBe("Space");
    expect(single.get("base")?.has("space-right")).toBe(false);
    expect(dual.get("base")?.get("space-left")?.press?.tap).toBe("Space");
    expect(dual.get("base")?.get("space-right")?.press?.tap).toBe("Backspace");
    expect(dual.get("nav")?.get("space-right")?.press?.tap).toBe("Delete");
    expect(dual.get("nav")?.get("space-left")?.press?.transparent).toBe(true);
    expect(value(resolveBindings(index, "demo", one, keymap))).toEqual(single);
    expect(keymap.layers[0]!.bindings).toHaveLength(5);
  });

  test("never applies a dormant element binding to another switch sharing its address", () => {
    const { layout } = pair();
    const keymap = value(
      validateKeymap(
        only(layout, { target: element("space"), tap: "Space" }),
        layout,
      ),
    );
    const index = indexBindings(layout);
    expect(
      value(resolveBindings(index, "demo", one, keymap))
        .get("0")
        ?.get("space")?.press?.tap,
    ).toBe("Space");
    expect(
      value(resolveBindings(index, "demo", split, keymap)).get("0")?.size,
    ).toBe(0);
  });

  test("distinguishes known document targets from compatibility with a chosen named layout", () => {
    const { layout, elements } = pair();
    layout.layouts.push({
      id: "other",
      elements: [
        {
          ...elements[0]!,
          id: "other-key",
          address: { kind: "matrix", row: 9, col: 9 },
        },
      ],
    });
    const map = value(
      validateKeymap(
        only(layout, { target: matrix(9, 9), tap: "Other" }),
        layout,
      ),
    );
    const index = indexBindings(layout);
    expect(errors(resolveBindings(index, "demo", one, map))).toEqual([
      ["INCOMPATIBLE_KEYMAP", `${atBinding(0)}/target`, "error"],
    ]);
    expect(
      value(resolveBindings(index, "other", new Set(["other-key"]), map))
        .get("0")
        ?.get("other-key")?.press?.tap,
    ).toBe("Other");
  });

  test("preserves qualification for aliases and IDs containing delimiters", () => {
    const { layout, elements } = pair();
    const first = "part:/~1";
    const second = "part";
    layout.layouts = [
      {
        id: first,
        elements: [
          {
            ...elements[0]!,
            id: "key",
            position: { kind: "position", index: 56, layout: first },
          },
        ],
      },
      {
        id: second,
        elements: [
          {
            ...elements[0]!,
            id: "/~1:key",
            position: { kind: "position", index: 56, layout: second },
          },
        ],
      },
    ];
    layout.defaultLayout = first;
    const index = indexBindings(value(validateLayout(layout)));
    for (const binding of [
      { target: element("key", first), tap: "Qualified" },
      { target: position(56, first), tap: "Qualified" },
    ]) {
      const map = value(validateKeymap(only(layout, binding), layout));
      expect(
        value(resolveBindings(index, first, new Set(["key"]), map))
          .get("0")
          ?.get("key")?.press?.tap,
      ).toBe("Qualified");
      expect(
        errors(resolveBindings(index, second, new Set(["/~1:key"]), map)),
      ).toEqual([["INCOMPATIBLE_KEYMAP", `${atBinding(0)}/target`, "error"]]);
    }
  });

  test("warns on unused duplicate active addresses, but rejects references from any layer", () => {
    const { layout, keymap, elements } = pair();
    delete elements[3]!.when;
    const colliding = new Set([...one, "space-left"]);
    const index = indexBindings(layout);
    const geometry = resolveBindings(index, "demo", colliding);
    expect(geometry.ok).toBe(true);
    expect(diagnosticFields(geometry)).toEqual([
      ["DUPLICATE_ADDRESS", "/layouts/0/elements/3/address", "warning"],
    ]);
    const base = keymap.layers[0]!;
    base.bindings = base.bindings.filter(
      ({ target }) =>
        !(target.kind === "matrix" && target.row === 1 && target.col === 0),
    );
    expect(validateKeymap(keymap, layout).ok).toBe(true);
    expect(errors(resolveBindings(index, "demo", colliding, keymap))).toEqual([
      ["AMBIGUOUS_TARGET", `${atBinding(2, 1)}/target`, "error"],
    ]);
    expect(resolveBindings(index, "demo", split, keymap).ok).toBe(true);
  });

  test("rejects different targets converging on one active press", () => {
    const { layout, elements } = pair();
    elements[0]!.position = { kind: "position", index: 56, layout: "demo" };
    const map = value(
      validateKeymap(
        only(
          layout,
          { target: matrix(0, 0), tap: "Matrix" },
          { target: position(56), tap: "Position" },
          { target: element("k1"), tap: "Element" },
        ),
        layout,
      ),
    );
    expect(
      errors(resolveBindings(indexBindings(layout), "demo", one, map)),
    ).toEqual([
      ["DUPLICATE_BINDING", `${atBinding(1)}/target`, "error"],
      ["DUPLICATE_BINDING", `${atBinding(2)}/target`, "error"],
    ]);
  });

  test("allows an empty named layout without a map or with one empty layer", () => {
    const { layout } = pair();
    layout.layouts[0]!.elements = [];
    const index = indexBindings(layout);
    expect(value(resolveBindings(index, "demo", new Set())).size).toBe(0);
    const map = value(validateKeymap(only(layout), layout));
    expect(
      value(resolveBindings(index, "demo", new Set(), map)).get("0")?.size,
    ).toBe(0);
  });
});

describe("press and turn bindings", () => {
  test("rejects a press on a turn-only body, then permits a push and turn on a push-capable encoder", () => {
    const { layout, elements } = pair();
    const map = only(
      layout,
      { target: element("encoder-0"), tap: "Mute" },
      { target: turn, turn: { cw: "Vol+" } },
    );
    expect(errors(validateKeymap(map, layout))).toEqual([
      ["INVALID_INPUT", `${atBinding(0)}/target`, "error"],
    ]);
    elements[5]!.address = { kind: "matrix", row: 0, col: 9 };
    const index = indexBindings(layout);
    const layer = value(
      resolveBindings(index, "demo", one, value(validateKeymap(map, layout))),
    ).get("0");
    expect(layer?.get("encoder-0")?.press?.tap).toBe("Mute");
    expect(layer?.get("encoder-0")?.turn?.turn?.cw).toBe("Vol+");
    map.layers[0]!.bindings.push({ target: matrix(0, 9), tap: "Second press" });
    expect(
      errors(
        resolveBindings(index, "demo", one, value(validateKeymap(map, layout))),
      ),
    ).toEqual([["DUPLICATE_BINDING", `${atBinding(2)}/target`, "error"]]);
  });

  test.each<[Binding, string]>([
    [{ target: turn, turn: {} }, "/turn"],
    [{ target: turn, turn: { ccw: "Vol-" }, tap: "Other" }, "/tap"],
    [
      { target: turn, turn: { ccw: "Vol-" }, transparent: true },
      "/transparent",
    ],
    [{ target: matrix(0, 0), turn: { cw: "Other" } }, "/turn"],
    [{ target: matrix(0, 0) }, ""],
    [{ target: matrix(0, 0), disabled: true, transparent: true }, ""],
    [{ target: matrix(0, 0), disabled: true, legends: [] }, "/legends"],
  ])("rejects invalid action fields %j", (binding, field) => {
    const { layout } = pair();
    expect(errors(validateKeymap(only(layout, binding), layout))).toEqual([
      ["INVALID_INPUT", `${atBinding(0)}${field}`, "error"],
    ]);
  });

  test("preserves empty legend overrides, hold actions and one disabled flag", () => {
    const { layout } = pair();
    const map = only(
      layout,
      { target: matrix(0, 0), legends: [] },
      { target: matrix(0, 1), hold: "Ctrl" },
      { target: matrix(1, 0), disabled: true, transparent: false },
    );
    expect(value(validateKeymap(map, layout))).toEqual(map);
  });
});

test("Sonsei keeps all ten layers, physical index 56, and gaps at positions 52–55", () => {
  const layout = value(
    validateLayout(readFileSync(`${sonsei}/native-approximate.json`, "utf8")),
  );
  const map = value(
    validateKeymap(
      readFileSync(`${sonsei}/native-keymap-synthetic.json`, "utf8"),
      layout,
    ),
  );
  const ids = new Set(layout.layouts[0]!.elements.map(({ id }) => id));
  const resolved = value(
    resolveBindings(indexBindings(layout), "sonsei", ids, map),
  );
  expect(resolved.size).toBe(10);
  expect(resolved.get("0")?.get("k56")?.press?.raw).toBe("1056");
  expect(resolved.get("1")?.get("k56")?.press?.raw).toBe("1116");
  for (const hole of [52, 53, 54, 55]) {
    expect(resolved.get("0")?.has(`k${hole}`)).toBe(false);
    expect(
      errors(
        validateKeymap(
          only(layout, { target: position(hole, "sonsei"), raw: "unmapped" }),
          layout,
        ),
      ),
    ).toEqual([["UNKNOWN_TARGET", `${atBinding(0)}/target`, "error"]]);
  }
});
