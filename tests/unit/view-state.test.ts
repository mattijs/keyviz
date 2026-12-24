import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import type { KeymapDocument, LayoutDocument } from "../../src/model/types.js";
import {
  createState,
  defaultViewState,
  KeyvizError,
  reduceState,
  resolveView,
} from "../../src/model/view-state.js";
import type { Action, KeyboardState } from "../../src/model/view-state.js";

const layoutPath = "docs/examples/layout.json";
const keymapPath = "docs/examples/keymap.json";
const sonsei = "tests/fixtures/keyboards/sonsei";

function read<T>(path: string): T {
  return JSON.parse(readFileSync(path, "utf8")) as T;
}

function pair() {
  return {
    layout: read<LayoutDocument>(layoutPath),
    keymap: read<KeymapDocument>(keymapPath),
  };
}

function expectsError(
  operation: () => unknown,
  code: string,
  path: string,
): void {
  try {
    operation();
  } catch (error) {
    expect(error).toBeInstanceOf(KeyvizError);
    const failure = error as KeyvizError;
    expect(failure.code).toBe(code);
    expect(
      failure.diagnostics.find((entry) => entry.severity === "error")?.path,
    ).toBe(path);
    return;
  }
  throw new Error(`Expected ${code}`);
}

describe("view state and layer transitions", () => {
  test("resolves all four independent paired views from option and layer commands", () => {
    const fixture = read<{
      views: {
        spacebar: string;
        layer: string;
        ids: string[];
        legends: string[][];
      }[];
    }>("docs/examples/expectations.json");
    const input = pair();
    expect(defaultViewState(input.layout, input.keymap)).toEqual({
      layout: "demo",
      choices: { spacebar: "one" },
      layer: "base",
      selected: [],
      pressed: [],
    });
    let current = createState(input);
    for (const { spacebar, layer, ids, legends } of fixture.views) {
      current = reduceState(current, {
        type: "setChoice",
        option: "spacebar",
        choice: spacebar,
      });
      current = reduceState(current, { type: "setLayer", layer });
      const { elements } = resolveView(current);
      expect(elements.map(({ id }) => id)).toEqual(ids);
      expect(
        elements.map((element) => element.legends.map(({ text }) => text)),
      ).toEqual(legends);
    }
  });

  test("honors an explicit exact layer and wraps in declaration order", () => {
    const input = pair();
    const navigation = createState({ ...input, layer: "nav" });
    expect(navigation.state.layer).toBe("nav");
    expect(reduceState(navigation, { type: "setLayer", layer: "nav" })).toBe(
      navigation,
    );
    const base = reduceState(navigation, { type: "nextLayer" });
    expect(base.state.layer).toBe("base");
    expect(reduceState(base, { type: "previousLayer" }).state.layer).toBe(
      "nav",
    );
    expectsError(
      () => createState({ ...input, layer: "Nav" }),
      "UNKNOWN_LAYER",
      "/layer",
    );
    expectsError(
      () => reduceState(base, { type: "setLayer", layer: "" }),
      "UNKNOWN_LAYER",
      "/layer",
    );
  });

  test("allows an empty active layout, an absent map, and one empty layer", () => {
    const { layout, keymap } = pair();
    layout.layouts[0]!.elements = [];
    const geometry = createState({ layout });
    expect(geometry.state).not.toHaveProperty("layer");
    expect(geometry).not.toHaveProperty("keymap");
    expect(resolveView(geometry).elements).toEqual([]);
    expect(reduceState(geometry, { type: "nextLayer" })).toBe(geometry);
    expect(reduceState(geometry, { type: "previousLayer" })).toBe(geometry);
    expect(reduceState(geometry, { type: "replaceKeymap", map: null })).toBe(
      geometry,
    );
    expectsError(
      () => reduceState(geometry, { type: "replaceKeymap" } as Action),
      "INVALID_INPUT",
      "/map",
    );
    expectsError(
      () => createState({ layout, layer: "base" }),
      "UNKNOWN_LAYER",
      "/layer",
    );
    expectsError(
      () => reduceState(geometry, { type: "setLayer", layer: "base" }),
      "UNKNOWN_LAYER",
      "/layer",
    );

    keymap.layers = [{ id: "0", name: "One", bindings: [] }];
    const one = reduceState(geometry, { type: "replaceKeymap", map: keymap });
    expect(one.state.layer).toBe("0");
    expect(resolveView(one).elements).toEqual([]);
    expect(reduceState(one, { type: "nextLayer" })).toBe(one);
    expect(reduceState(one, { type: "previousLayer" })).toBe(one);
  });

  test("retains an existing layer ID when replacing the map and refreshes its content", () => {
    const input = pair();
    const nav = createState({ ...input, layer: "nav" });
    expect(reduceState(nav, { type: "replaceKeymap", map: input.keymap })).toBe(
      nav,
    );
    const replacement = structuredClone(input.keymap);
    replacement.layers[1]!.name = "Changed title";
    replacement.layers[1]!.bindings[0]!.tap = "Updated";
    const updated = reduceState(nav, {
      type: "replaceKeymap",
      map: replacement,
    });
    expect(updated.state.layer).toBe("nav");
    expect(updated.keymap?.layers[1]?.name).toBe("Changed title");
    expect(resolveView(updated).elements[0]?.accessibleName).toBe("Updated");
    expect(resolveView(nav).elements[0]?.accessibleName).toBe("Home");
    replacement.layers.pop();
    const base = reduceState(updated, {
      type: "replaceKeymap",
      map: replacement,
    });
    expect(base.state.layer).toBe("base");
    const detached = reduceState(base, { type: "replaceKeymap", map: null });
    expect(detached.state).not.toHaveProperty("layer");
    expect(
      resolveView(detached).elements[0]?.legends.map(({ text }) => text),
    ).toEqual(["Q"]);
  });
});

describe("variant and interaction transitions", () => {
  test("filters selected, pressed, focused and hovered IDs without transferring them to the replacement key", () => {
    let current = createState(pair());
    current = reduceState(current, {
      type: "select",
      ids: ["k1", "space", "k1"],
    });
    current = reduceState(current, {
      type: "setPressed",
      ids: ["space", "k1"],
    });
    current = reduceState(current, { type: "setFocus", id: "k1" });
    current = reduceState(current, { type: "setHover", id: "space" });
    expect(reduceState(current, { type: "select", ids: ["space", "k1"] })).toBe(
      current,
    );
    const nav = reduceState(current, { type: "setLayer", layer: "nav" });
    expect(nav.state.selected).toEqual(["k1", "space"]);
    expect(nav.state.focused).toBe("k1");
    const split = reduceState(nav, {
      type: "setChoice",
      option: "spacebar",
      choice: "split",
    });
    expect(split.state.selected).toEqual(["k1"]);
    expect(split.state.pressed).toEqual(["k1"]);
    expect(split.state.focused).toBe("k1");
    expect(split.state).not.toHaveProperty("hovered");
    expect(split.state.layer).toBe("nav");
    expect(
      resolveView(split).elements.find(({ id }) => id === "space-left"),
    ).toMatchObject({
      selected: false,
      pressed: false,
      focused: false,
      hovered: false,
    });
    expect(
      reduceState(split, {
        type: "setChoice",
        option: "spacebar",
        choice: "split",
      }),
    ).toBe(split);
    expect(reduceState(split, { type: "setFocus" }).state).not.toHaveProperty(
      "focused",
    );
  });

  test("checks conflicts even in inactive layers and keeps the previous snapshot on failure", () => {
    const input = pair();
    input.keymap.layers[0]!.bindings.shift();
    const physical = input.layout.layouts[0]!;
    physical.elements.push({
      ...physical.elements[0]!,
      id: "conflict",
      when: { spacebar: "split" },
    });
    const current = reduceState(createState(input), {
      type: "select",
      ids: ["space"],
    });
    const snapshot = resolveView(current);
    expectsError(
      () =>
        reduceState(current, {
          type: "setChoice",
          option: "spacebar",
          choice: "split",
        }),
      "AMBIGUOUS_TARGET",
      "/layers/1/bindings/0/target",
    );
    expect(current.state.choices.spacebar).toBe("one");
    expect(current.state.selected).toEqual(["space"]);
    expect(resolveView(current)).toEqual(snapshot);
    const broken = structuredClone(input.keymap);
    broken.layers[0]!.bindings[0]!.target = {
      kind: "matrix",
      row: 99,
      col: 99,
    };
    expectsError(
      () => reduceState(current, { type: "replaceKeymap", map: broken }),
      "UNKNOWN_TARGET",
      "/layers/0/bindings/0/target",
    );
    expectsError(
      () =>
        reduceState(current, {
          type: "setChoice",
          option: "bad~/option",
          choice: "one",
        }),
      "UNKNOWN_OPTION",
      "/choices/bad~0~1option",
    );
    expectsError(
      () => reduceState(current, { type: "setHover", id: "space-left" }),
      "UNKNOWN_TARGET",
      "/id",
    );
    expect(resolveView(current)).toEqual(snapshot);
  });

  test("applies new named-layout defaults and clears scoped IDs only on a successful change", () => {
    const input = pair();
    const other = structuredClone(input.layout.layouts[0]!);
    other.id = "another";
    other.options![0]!.default = "split";
    input.layout.layouts.push(other);
    let current = createState({ ...input, layer: "nav" });
    current = reduceState(current, { type: "select", ids: ["k1"] });
    current = reduceState(current, { type: "setPressed", ids: ["k1"] });
    current = reduceState(current, { type: "setFocus", id: "k1" });
    current = reduceState(current, { type: "setHover", id: "k1" });
    const renamed = reduceState(current, {
      type: "setLayout",
      layout: "another",
    });
    expect(renamed.state).toEqual({
      layout: "another",
      choices: { spacebar: "split" },
      layer: "nav",
      selected: [],
      pressed: [],
    });
    expect(renamed.keymap).toBe(current.keymap);

    const qualified = structuredClone(input.keymap);
    qualified.layers[0]!.bindings[0]!.target = {
      kind: "element",
      layout: "demo",
      id: "k1",
    };
    const attached = reduceState(current, {
      type: "replaceKeymap",
      map: qualified,
    });
    expectsError(
      () => reduceState(attached, { type: "setLayout", layout: "another" }),
      "INCOMPATIBLE_KEYMAP",
      "/layers/0/bindings/0/target",
    );
    expect(attached.state).toBe(current.state);
    const detached = reduceState(attached, {
      type: "replaceKeymap",
      map: null,
    });
    expect(
      reduceState(detached, { type: "setLayout", layout: "another" }).state
        .selected,
    ).toEqual([]);
  });
});

describe("resolved legends and immutable snapshots", () => {
  test("resolves a declared positional alias to the same matrix-bearing element", () => {
    const { layout, keymap } = pair();
    layout.layouts[0]!.elements[0]!.position = {
      kind: "position",
      index: 56,
      layout: "demo",
    };
    keymap.layers[0]!.bindings[0]!.target = {
      kind: "position",
      index: 56,
      layout: "demo",
    };
    const current = createState({ layout, keymap });
    expect(resolveView(current).elements[0]).toMatchObject({
      id: "k1",
      accessibleName: "Q, Ctrl",
    });
    const nav = reduceState(current, { type: "setLayer", layer: "nav" });
    expect(resolveView(nav).elements[0]).toMatchObject({
      id: "k1",
      accessibleName: "Home",
    });
  });

  test("keeps explicit labels, raw literals, disabled and transparent descriptions, and knob turns", () => {
    const { layout, keymap } = pair();
    const base = keymap.layers[0]!.bindings;
    base[0]!.legends = [];
    delete base[1]!.tap;
    base[1]!.raw = "<raw& 🧪>";
    delete base[2]!.tap;
    base[2]!.disabled = true;
    const current = createState({ layout, keymap });
    const view = resolveView(current);
    const [blank, raw, disabled, knob] = view.elements;
    expect(blank).toMatchObject({ legends: [], accessibleName: "Q, Ctrl" });
    expect(raw).toMatchObject({
      legends: [{ text: "<raw& 🧪>", anchor: "center" }],
      accessibleName: "<raw& 🧪>",
    });
    expect(disabled).toMatchObject({ legends: [], accessibleName: "Disabled" });
    expect(knob).toMatchObject({
      accessibleName: "Vol, Clockwise: Vol+, Counterclockwise: Vol-",
      turn: { cw: "Vol+", ccw: "Vol-" },
    });
    const nav = reduceState(current, { type: "setLayer", layer: "nav" });
    expect(resolveView(nav).elements[2]).toMatchObject({
      legends: [{ text: "▽", anchor: "center" }],
      accessibleName: "Transparent",
    });
  });

  test("owns detached copies of layouts, maps, action IDs and nested view data", () => {
    const input = pair();
    const start = createState(input);
    const ids = ["k1"];
    const selected = reduceState(start, { type: "select", ids });
    input.layout.layouts[0]!.elements[0]!.pose.x = 999;
    input.keymap.layers[0]!.bindings[0]!.tap = "mutated";
    ids[0] = "k2";
    expect(selected.state.selected).toEqual(["k1"]);
    expect(start.layout.layouts[0]?.elements[0]?.pose.x).toBe(-0.5);
    const view = resolveView(selected);
    expect(view.elements[0]?.accessibleName).toBe("Q, Ctrl");
    for (const object of [
      selected,
      selected.state,
      selected.state.choices,
      selected.state.selected,
      selected.layout.layouts[0]?.elements[0]?.pose,
      selected.keymap?.layers[0]?.bindings[0]?.target,
      view,
      view.elements,
      view.elements[0]?.press?.target,
      view.elements[0]?.legends[0],
    ]) {
      expect(Object.isFrozen(object)).toBe(true);
    }
    expect(Object.isFrozen(input.layout)).toBe(false);
    expect(Object.isFrozen(input.keymap)).toBe(false);
    expect(Object.isFrozen(ids)).toBe(false);
  });

  test("copies only supported fields when restoring a plain state snapshot", () => {
    let original = createState(pair());
    original = reduceState(original, { type: "setFocus", id: "k1" });
    original = reduceState(original, { type: "setHover", id: "k2" });
    original = reduceState(original, { type: "select", ids: ["k1"] });
    const saved = structuredClone(original);
    const extra = { callerOwned: ["text"] };
    Object.assign(saved.state, { extra });
    const restored = reduceState(saved, { type: "nextLayer" });
    expect(restored.state).toMatchObject({
      layer: "nav",
      focused: "k1",
      hovered: "k2",
      selected: ["k1"],
    });
    expect(restored.state).not.toHaveProperty("extra");
    expect(Object.isFrozen(extra)).toBe(false);
    expect(Object.isFrozen(extra.callerOwned)).toBe(false);
    const malformed = {
      ...saved,
      state: { ...saved.state, selected: null },
    } as unknown as KeyboardState;
    expectsError(
      () => resolveView(malformed),
      "INVALID_INPUT",
      "/state/selected",
    );
  });

  test("switches Sonsei layer 0 to layer 1 while retaining physical index 56 and its accessible label", () => {
    const current = createState({
      layout: read<LayoutDocument>(`${sonsei}/native-approximate.json`),
      keymap: read<KeymapDocument>(`${sonsei}/native-keymap-synthetic.json`),
    });
    const layerOne = reduceState(current, { type: "nextLayer" });
    const first = resolveView(current).elements.find(({ id }) => id === "k56");
    const second = resolveView(layerOne).elements.find(
      ({ id }) => id === "k56",
    );
    expect(current.state.layer).toBe("0");
    expect(layerOne.state.layer).toBe("1");
    expect(first?.accessibleName).toBe("1056");
    expect(second?.accessibleName).toBe("1116");
    expect(layerOne.layout).toBe(current.layout);
  });
});
