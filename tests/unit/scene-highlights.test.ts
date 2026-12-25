import { expect, test } from "vitest";
import layout from "../../docs/examples/layout.json" with { type: "json" };
import keymap from "../../docs/examples/keymap.json" with { type: "json" };
import expected from "../../docs/examples/expectations.json" with { type: "json" };
import { themes } from "../../src/appearance/theme.js";
import type { Highlight } from "../../src/appearance/highlights.js";
import type { BindingQuery } from "../../src/model/binding-query.js";
import { createState, reduceState } from "../../src/model/view-state.js";
import { validateLayout } from "../../src/model/validate-layout.js";
import { validateKeymap } from "../../src/model/validate-keymap.js";
import { compileScene } from "../../src/scene/compile.js";
import { findKeysByBinding } from "../../src/scene/highlights.js";
import type { Scene } from "../../src/scene/compile.js";
import f15 from "../fixtures/synthetic/f15/viewport.native.json" with { type: "json" };
import f17 from "../fixtures/synthetic/f17/overlap.native.json" with { type: "json" };
import sonsei from "../fixtures/keyboards/sonsei/native-approximate.json" with { type: "json" };
import sonseiMap from "../fixtures/keyboards/sonsei/native-keymap-synthetic.json" with { type: "json" };
import { alice } from "../fixtures/synthetic/f22/alice.js";
import { encoders } from "../fixtures/synthetic/f25/encoders.js";
import synthetic from "../fixtures/synthetic/expectations.json" with { type: "json" };

const groups = expected.highlights.groups as Highlight[];

function state(source: unknown = layout, mapping: unknown = keymap) {
  const parsed = validateLayout(source);
  if (!parsed.ok) throw new Error(JSON.stringify(parsed.diagnostics));
  if (mapping === null) return createState({ layout: parsed.value });
  const actions = validateKeymap(mapping, parsed.value);
  if (!actions.ok) throw new Error(JSON.stringify(actions.diagnostics));
  return createState({ layout: parsed.value, keymap: actions.value });
}

function geometry(scene: Scene) {
  return [
    scene.bounds,
    scene.contentBounds,
    scene.elements.map(({ id, outline, transform, worldBounds, inverse }) => ({
      id,
      outline,
      transform,
      worldBounds,
      inverse,
    })),
  ];
}

function body(scene: Scene, id: string) {
  return scene.elements.find((element) => element.id === id)!;
}

function withGroups(
  input: ReturnType<typeof state>,
  highlights: readonly Highlight[],
) {
  return { ...input, state: { ...input.state, highlights } };
}

test("F30 keeps ordered groups, descriptions, winning paint and independent selection", () => {
  let current = state();
  current = reduceState(current, { type: "select", ids: ["k2"] });
  current = reduceState(current, { type: "setFocus", id: "k2" });
  const appearance = {
    overrides: [{ layout: "demo", id: "k2", fill: "#777777", text: "#777777" }],
  };
  const base = compileScene({ ...withGroups(current, groups), appearance });
  const baseline = compileScene({ ...current, appearance });
  expect(geometry(base)).toEqual(geometry(baseline));
  expect(baseline.diagnostics).toEqual([
    expect.objectContaining({ code: "LOW_CONTRAST", elementId: "k2" }),
  ]);
  expect(base.diagnostics).toEqual([]);
  for (const fixture of expected.highlights.base) {
    const key = body(base, fixture.id);
    expect(key).toMatchObject(fixture);
    expect(key.legends.every(({ color }) => color === fixture.paint.text)).toBe(
      true,
    );
    expect(key.highlightMarker).toEqual({
      stroke: fixture.paint.stroke,
      inset: 0.02,
      strokeWidth: 0.02,
      dash: [0.06, 0.04],
    });
    expect(Object.isFrozen(key.highlightMarker?.dash)).toBe(true);
  }
  expect(body(base, "k2")).toMatchObject({
    accessibleName: "Enter",
    selected: true,
    focused: true,
  });
  expect(body(base, "k1")).toMatchObject({ selected: false, focused: false });
  expect(body(base, "k2").paint).toMatchObject({
    selected: "#922D00",
    focus: "#1243AD",
  });

  const navigation = reduceState(current, { type: "setLayer", layer: "nav" });
  const nav = compileScene(withGroups(navigation, groups));
  expect(body(nav, "k2")).toMatchObject(expected.highlights.navigationK2);
  const dark = compileScene({
    ...withGroups(navigation, groups),
    appearance: { colorMode: "dark" },
  });
  expect(body(dark, "k2").paint).toMatchObject(
    expected.highlights.darkNavigationK2,
  );
  expect(geometry(dark)).toEqual(geometry(base));
  const cleared = compileScene({
    ...withGroups(navigation, []),
    appearance: { colorMode: "dark" },
  });
  expect(body(cleared, "k2")).toMatchObject({
    highlightIds: [],
    highlightLabels: [],
    selected: true,
    focused: true,
  });
  expect(body(cleared, "k2").highlightMarker).toBeUndefined();
});

test.each(expected.bindingQueries)(
  "F31 paired $layer / $spacebar query $query",
  ({ layer, spacebar, query, ids }) => {
    const variant = reduceState(state(), {
      type: "setChoice",
      option: "spacebar",
      choice: spacebar,
    });
    const view = reduceState(variant, { type: "setLayer", layer });
    const binding = query as BindingQuery;
    const scene = compileScene(
      withGroups(view, [
        { id: "query", label: "Query", style: "shortcut", query: binding },
      ]),
    );
    const matches = findKeysByBinding(scene, binding);
    expect(matches).toEqual(ids);
    expect(Object.isFrozen(matches)).toBe(true);
    expect(
      scene.elements
        .filter(({ highlightIds }) => highlightIds.length)
        .map(({ id }) => id),
    ).toEqual(matches);
  },
);

test("physical groups retain declared inactive members and deduplicate caller keys", () => {
  const original = state();
  const keys = ["space-right", "space-right", "k1"];
  const highlights: Highlight[] = [
    { id: "dormant", label: "Right space", style: "shortcut", keys },
  ];
  const one = compileScene(withGroups(original, highlights));
  expect(body(one, "k1").highlightIds).toEqual(["dormant"]);
  expect(one.elements.some(({ id }) => id === "space-right")).toBe(false);
  const split = reduceState(original, {
    type: "setChoice",
    option: "spacebar",
    choice: "split",
  });
  const activated = compileScene(withGroups(split, highlights));
  expect(body(activated, "space-right").highlightIds).toEqual(["dormant"]);
  keys.push("k2");
  expect(body(activated, "k2").highlightIds).toEqual([]);
  expect(Object.isFrozen(body(activated, "space-right").highlightIds)).toBe(
    true,
  );
});

test("highlight markers stay visible with zero base stroke and clamp to a narrow body", () => {
  const parsed = validateLayout(layout);
  if (!parsed.ok) throw new Error(JSON.stringify(parsed.diagnostics));
  const tiny = parsed.value.layouts[0]!.elements.find(({ id }) => id === "k1")!;
  tiny.shape = { type: "rect", w: 0.04, h: 0.1 };
  const theme = { ...themes.default, metrics: { strokeWidth: 0 } };
  const scene = compileScene({
    ...withGroups(state(parsed.value), groups),
    appearance: { theme },
  });
  const ordinary = body(scene, "k2");
  expect(ordinary.paint.strokeWidth).toBe(0);
  expect(ordinary.highlightMarker).toMatchObject({
    inset: 0.02,
    strokeWidth: 0.02,
    dash: [0.06, 0.04],
  });
  const narrow = body(scene, "k1");
  expect(narrow.paint.strokeWidth).toBe(0);
  expect(narrow.highlightMarker).toMatchObject({
    inset: 0.01,
    strokeWidth: 0.01,
    dash: [0.03, 0.02],
  });
});

test("F31 Alice returns both actual B actions in order and separates disabled and printed labels", () => {
  const { layout, keymap } = alice();
  const original = createState({ layout, keymap });
  const base = compileScene(original);
  expect(findKeysByBinding(base, { tap: "B" })).toEqual(synthetic.f22.bIds);
  expect(findKeysByBinding(base, { tap: "b" })).toEqual([]);
  const alternate = compileScene(
    reduceState(original, { type: "setLayer", layer: "alternate" }),
  );
  expect(findKeysByBinding(alternate, { tap: "B" })).toEqual(["b-left"]);
  expect(findKeysByBinding(alternate, { disabled: true })).toEqual(["b-right"]);
  expect(findKeysByBinding(alternate, { transparent: true })).toEqual([]);
  const legendsOnly = compileScene(createState({ layout }));
  expect(body(legendsOnly, "b-right").legends[0]!.text).toBe("B");
  expect(findKeysByBinding(legendsOnly, { tap: "B" })).toEqual([]);
});

test("F31 matches raw-only Sonsei and each encoder turn independently of push", () => {
  const rawScene = compileScene(state(sonsei, sonseiMap));
  expect(findKeysByBinding(rawScene, { raw: "1056" })).toEqual(["k56"]);
  expect(findKeysByBinding(rawScene, { tap: "1056" })).toEqual([]);
  expect(findKeysByBinding(rawScene, { raw: "1052" })).toEqual([]);
  const { layout, keymap } = encoders();
  const original = createState({ layout, keymap });
  const first = compileScene(original);
  const changed = compileScene(
    reduceState(original, { type: "setLayer", layer: "alternate" }),
  );
  for (const { id, cw, ccw, push, alternateCw } of synthetic.f25.encoders) {
    expect(findKeysByBinding(first, { cw })).toEqual([id]);
    expect(findKeysByBinding(first, { ccw })).toEqual([id]);
    expect(findKeysByBinding(first, { tap: push })).toEqual([id]);
    expect(findKeysByBinding(first, { tap: cw })).toEqual([]);
    expect(findKeysByBinding(changed, { cw: alternateCw })).toEqual([id]);
    expect(findKeysByBinding(changed, { ccw })).toEqual([id]);
    expect(findKeysByBinding(changed, { tap: push })).toEqual([id]);
  }
});

test("invalid query fields and values reject with stable paths and no accessor execution", () => {
  const scene = compileScene(state());
  const examples = [
    [null, "/query"],
    [{}, "/query"],
    [[{ tap: "Q" }], "/query"],
    [{ tap: "Q", hold: "Ctrl" }, "/query"],
    [{ legend: "Q" }, "/query/legend"],
    [{ tap: 2 }, "/query/tap"],
    [{ cw: false }, "/query/cw"],
    [{ transparent: false }, "/query/transparent"],
    [{ disabled: "true" }, "/query/disabled"],
  ] as const;
  for (const [query, path] of examples) {
    expect(() => findKeysByBinding(scene, query as BindingQuery)).toThrow(
      expect.objectContaining({
        code: "INVALID_HIGHLIGHT",
        diagnostics: [expect.objectContaining({ path })],
      }),
    );
  }
  let reads = 0;
  const unsafe = {
    get tap() {
      reads++;
      return "Q";
    },
  };
  expect(() => findKeysByBinding(scene, unsafe)).toThrow(
    expect.objectContaining({
      code: "INVALID_HIGHLIGHT",
      diagnostics: [expect.objectContaining({ path: "/query/tap" })],
    }),
  );
  expect(reads).toBe(0);
});

test("group validation rejects malformed, duplicate, noninteractive and cross-layout references", () => {
  const original = state();
  const good = { id: "pair", label: "Chord", style: "shortcut", keys: ["k1"] };
  const examples = [
    [[{ ...good, id: " " }], "/highlights/0/id"],
    [[{ ...good, label: " " }], "/highlights/0/label"],
    [[good, good], "/highlights/1/id"],
    [[{ ...good, style: "toString" }], "/highlights/0/style"],
    [[{ ...good, keys: [] }], "/highlights/0/keys"],
    [[{ ...good, keys: ["missing"] }], "/highlights/0/keys/0"],
    [[{ ...good, query: { tap: "Q" } }], "/highlights/0"],
    [
      [{ id: "bad", label: "Bad", style: "shortcut", query: { hold: true } }],
      "/highlights/0/query/hold",
    ],
  ] as const;
  for (const [highlights, path] of examples) {
    expect(() =>
      compileScene(withGroups(original, highlights as readonly Highlight[])),
    ).toThrow(
      expect.objectContaining({
        code: "INVALID_HIGHLIGHT",
        diagnostics: [expect.objectContaining({ path })],
      }),
    );
  }
  const decorated = state(f17, null);
  const otherLayout = state(f15, null);
  for (const [current, id] of [
    [decorated, "decal"],
    [otherLayout, "negative-key"],
  ] as const) {
    expect(() =>
      compileScene(withGroups(current, [{ ...good, keys: [id] }])),
    ).toThrow(
      expect.objectContaining({
        code: "INVALID_HIGHLIGHT",
        diagnostics: [
          expect.objectContaining({ path: "/highlights/0/keys/0" }),
        ],
      }),
    );
  }
});

test("custom styles must be own names in both palettes and a rejected replacement preserves the previous result", () => {
  const original = state();
  const { light, dark } = themes.default;
  const swatch = { fill: "#003355", text: "#FFFFFF", stroke: "#80BBEE" };
  const theme = {
    ...themes.default,
    light: { ...light, highlights: { ...light.highlights, toString: swatch } },
    dark: { ...dark, highlights: { ...dark.highlights, toString: swatch } },
  };
  const highlights = [
    { id: "custom", label: "Custom", style: "toString", keys: ["k2"] },
  ];
  const configured = {
    ...withGroups(original, highlights),
    appearance: { theme },
  };
  const before = compileScene(configured);
  expect(body(before, "k2").paint).toMatchObject(swatch);
  expect(() =>
    compileScene({ ...configured, appearance: { theme: themes.default } }),
  ).toThrow(expect.objectContaining({ code: "INVALID_HIGHLIGHT" }));
  expect(() =>
    compileScene({ ...configured, appearance: { theme: { ...theme, dark } } }),
  ).toThrow(expect.objectContaining({ code: "INVALID_APPEARANCE" }));
  expect(compileScene(configured)).toEqual(before);
  expect(
    compileScene(withGroups(original, [])).elements.every(
      ({ highlightIds }) => highlightIds.length === 0,
    ),
  ).toBe(true);
});
