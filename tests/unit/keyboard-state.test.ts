import { expect, test } from "vitest";
import layout from "../../docs/examples/layout.json" with { type: "json" };
import keymap from "../../docs/examples/keymap.json" with { type: "json" };
import expected from "../../docs/examples/expectations.json" with { type: "json" };
import { themes } from "../../src/appearance/theme.js";
import type { Highlight } from "../../src/appearance/highlights.js";
import type { KeyboardState } from "../../src/state/keyboard.js";
import { createState, reduceState } from "../../src/state/keyboard.js";
import { createState as createModelState } from "../../src/model/view-state.js";
import { validateLayout } from "../../src/model/validate-layout.js";
import { validateKeymap } from "../../src/model/validate-keymap.js";
import { compileScene } from "../../src/scene/compile.js";
import { findKeysByBinding } from "../../src/scene/highlights.js";

const groups = expected.highlights.groups as Highlight[];

function nativePair() {
  const parsed = validateLayout(layout);
  if (!parsed.ok) throw new Error(JSON.stringify(parsed.diagnostics));
  const actions = validateKeymap(keymap, parsed.value);
  if (!actions.ok) throw new Error(JSON.stringify(actions.diagnostics));
  return { layout: parsed.value, keymap: actions.value };
}

function assertKeyError(run: () => unknown, code: string, path: string) {
  expect(run).toThrow(
    expect.objectContaining({
      code,
      diagnostics: [expect.objectContaining({ path })],
    }),
  );
}

test("F34 keeps selection through a variant, accepts a renamed layer and leaves snapshots owned", () => {
  const input = nativePair();
  const initial = createState(input);
  expect(compileScene(initial)).toEqual(compileScene(createModelState(input)));
  const selected = reduceState(initial, {
    type: "select",
    ids: ["k1", "space"],
  });
  const split = reduceState(selected, {
    type: "setChoice",
    option: "spacebar",
    choice: "split",
  });
  const navigation = reduceState(split, { type: "setLayer", layer: "nav" });
  const volume = { turn: { cw: "Vol+", ccw: "Vol-" } };
  const baseActions = [
    { tap: "Q", hold: "Ctrl" },
    { tap: "Enter" },
    { tap: "Space" },
  ];
  const actionsByView = [
    [...baseActions, volume],
    [...baseActions, { tap: "Backspace" }, volume],
    [
      { tap: "Home" },
      { tap: "End" },
      { transparent: true },
      { tap: "Delete" },
      undefined,
    ],
  ];
  const namesByView = [
    [
      "Q, Ctrl",
      "Enter",
      "Space",
      "Vol, Clockwise: Vol+, Counterclockwise: Vol-",
    ],
    [
      "Q, Ctrl",
      "Enter",
      "Space",
      "Backspace",
      "Vol, Clockwise: Vol+, Counterclockwise: Vol-",
    ],
    ["Home", "End", "Transparent", "Delete", "Vol"],
  ];
  for (const [view, expectedIndex] of [
    [initial, 0],
    [selected, 0],
    [split, 1],
    [navigation, 2],
  ] as const) {
    const scene = compileScene(view);
    const { ids, legends, layer } = expected.views[expectedIndex]!;
    expect(view.state.layer).toBe(layer);
    expect(scene.elements.map(({ id }) => id)).toEqual(ids);
    expect(scene.elements.map(({ actions }) => actions)).toEqual(
      actionsByView[expectedIndex],
    );
    expect(scene.elements.map(({ accessibleName }) => accessibleName)).toEqual(
      namesByView[expectedIndex],
    );
    expect(
      scene.elements.map(({ legends }) => legends.map(({ text }) => text)),
    ).toEqual(legends);
    expect(scene.elements[0]!.paint).toEqual(expected.scene.k1Paint);
    expect(scene.diagnostics).toEqual([]);
  }
  expect(initial.state.selected).toEqual([]);
  expect(selected.state.selected).toEqual(["k1", "space"]);
  expect(split.state.selected).toEqual(["k1"]);
  const replacement = structuredClone(input.keymap);
  replacement.layers[1]!.name = "Movement";
  const renamed = reduceState(navigation, {
    type: "replaceKeymap",
    map: replacement,
  });
  expect(renamed.state).toBe(navigation.state);
  expect(renamed.keymap?.layers[1]?.name).toBe("Movement");
  expect(renamed.keymap).not.toBe(replacement);
  replacement.layers[1]!.name = "Changed later";
  replacement.layers[1]!.bindings[0]!.tap = "Changed later";
  const scene = compileScene(renamed);
  expect(scene.elements[0]).toMatchObject({
    actions: { tap: "Home" },
    accessibleName: "Home",
    selected: true,
  });
  expect(scene.elements.find(({ id }) => id === "space-left")).toMatchObject({
    actions: { transparent: true },
    accessibleName: "Transparent",
  });
  expect(navigation.keymap?.layers[1]?.name).toBe("Navigation");
  assertKeyError(
    () => reduceState(renamed, { type: "setLayer", layer: "missing" }),
    "UNKNOWN_LAYER",
    "/layer",
  );
  expect(reduceState(renamed, { type: "setLayer", layer: "nav" })).toBe(
    renamed,
  );
  expect(
    reduceState(renamed, {
      type: "replaceKeymap",
      map: structuredClone(renamed.keymap!),
    }),
  ).toBe(renamed);
  expect(compileScene(renamed)).toEqual(scene);
});

test("configure validates a layer, theme and highlights atomically and supports joint replacement", () => {
  const initial = createState(nativePair());
  const custom = { fill: "#224466", text: "#FFFFFF", stroke: "#111111" };
  const theme = {
    ...themes.default,
    id: "custom",
    light: {
      ...themes.default.light,
      highlights: { ...themes.default.light.highlights, custom },
    },
    dark: {
      ...themes.default.dark,
      highlights: { ...themes.default.dark.highlights, custom },
    },
  };
  const highlights: Highlight[] = [
    { id: "physical", label: "Physical", keys: ["k2", "k2"], style: "custom" },
  ];
  const configured = reduceState(initial, {
    type: "configure",
    patch: {
      layer: "nav",
      highlights,
      appearance: {
        theme,
        colorMode: "dark",
        overrides: [{ layout: "demo", id: "k1", fill: "#ABCDEF" }],
      },
    },
  });
  expect(configured.state.highlights[0]?.keys).toEqual(["k2"]);
  const oldScene = compileScene(configured);
  expect(oldScene.elements.find(({ id }) => id === "k2")?.paint).toMatchObject(
    custom,
  );
  custom.fill = "#999999";
  highlights[0] = { ...highlights[0]!, label: "Changed later" };
  expect(compileScene(configured)).toEqual(oldScene);
  assertKeyError(
    () =>
      reduceState(configured, {
        type: "configure",
        patch: { layer: "base", appearance: { theme: themes.default } },
      }),
    "INVALID_HIGHLIGHT",
    "/highlights/0/style",
  );
  assertKeyError(
    () =>
      reduceState(configured, {
        type: "configure",
        patch: {
          layer: "base",
          appearance: { theme: { ...theme, dark: themes.default.dark } },
          highlights: [],
        },
      }),
    "INVALID_APPEARANCE",
    "/appearance/theme/dark/highlights/custom",
  );
  expect(configured.state.layer).toBe("nav");
  expect(compileScene(configured)).toEqual(oldScene);
  const replacement = reduceState(configured, {
    type: "configure",
    patch: {
      layer: "base",
      appearance: { theme: themes.default },
      highlights: groups,
    },
  });
  expect(replacement.state.layer).toBe("base");
  expect(replacement.state.highlights).toHaveLength(2);
  expect(replacement.appearance).toMatchObject({
    theme: { id: "default" },
    colorMode: "dark",
    overrides: [{ fill: "#ABCDEF" }],
  });
  expect(
    compileScene(replacement).elements.find(({ id }) => id === "k2")
      ?.highlightIds,
  ).toEqual(["pair", "return"]);
  const cleared = reduceState(replacement, {
    type: "configure",
    patch: { appearance: { overrides: [] } },
  });
  expect(cleared.appearance.overrides).toEqual([]);
  expect(cleared.state).toBe(replacement.state);
});

test("explicit color modes remember a new system signal for the next system transition", () => {
  const initial = createState({
    ...nativePair(),
    systemMode: "light",
    highlights: groups,
  });
  const darkSignal = reduceState(initial, {
    type: "setSystemMode",
    mode: "dark",
  });
  expect(darkSignal).not.toBe(initial);
  expect(darkSignal.systemMode).toBe("dark");
  expect(darkSignal.appearance).toBe(initial.appearance);
  expect(darkSignal.state).toBe(initial.state);
  expect(compileScene(darkSignal)).toEqual(compileScene(initial));
  expect(reduceState(darkSignal, { type: "setSystemMode", mode: "dark" })).toBe(
    darkSignal,
  );
  const system = reduceState(darkSignal, {
    type: "configure",
    patch: { appearance: { colorMode: "system" } },
  });
  expect(system.appearance).toMatchObject({
    colorMode: "system",
    resolvedColorMode: "dark",
  });
  expect(compileScene(system).background).toBe(expected.scene.background.dark);
  const light = reduceState(system, { type: "setSystemMode", mode: "light" });
  expect(light.appearance).toMatchObject({
    colorMode: "system",
    resolvedColorMode: "light",
  });
  expect(compileScene(light).background).toBe(expected.scene.background.light);
  const explicitLight = reduceState(light, {
    type: "configure",
    patch: { appearance: { colorMode: "light" } },
  });
  expect(explicitLight).not.toBe(light);
  expect(compileScene(explicitLight)).toEqual(compileScene(light));
  const cleared = reduceState(light, { type: "setHighlights", highlights: [] });
  expect(cleared.appearance).toBe(light.appearance);
  expect(cleared.state.highlights).toEqual([]);
  assertKeyError(
    () =>
      reduceState(light, { type: "setSystemMode", mode: "auto" as "light" }),
    "INVALID_APPEARANCE",
    "/systemMode",
  );
});

test("no-op patches retain identity after color normalization and duplicate key collapse", () => {
  const initial = createState({
    ...nativePair(),
    highlights: groups,
    appearance: { overrides: [{ layout: "demo", id: "k1", fill: "#abcdef" }] },
  });
  expect(reduceState(initial, { type: "configure", patch: {} })).toBe(initial);
  expect(
    reduceState(initial, {
      type: "configure",
      patch: {
        layer: "base",
        appearance: {
          overrides: [{ layout: "demo", id: "k1", fill: "#ABCDEF" }],
        },
      },
    }),
  ).toBe(initial);
  const duplicate: Highlight[] = [
    {
      id: "pair",
      label: "Example chord",
      style: "shortcut",
      keys: ["k1", "k2", "k2"],
    },
    groups[1]!,
  ];
  expect(
    reduceState(initial, { type: "setHighlights", highlights: duplicate }),
  ).toBe(initial);
  assertKeyError(
    () =>
      reduceState(initial, {
        type: "configure",
        patch: { appearance: initial.appearance },
      }),
    "INVALID_APPEARANCE",
    "/appearance/resolvedColorMode",
  );
  let getterCalls = 0;
  const patch = {
    get highlights() {
      getterCalls++;
      return groups;
    },
  };
  assertKeyError(
    () => reduceState(initial, { type: "configure", patch }),
    "INVALID_HIGHLIGHT",
    "/highlights",
  );
  expect(getterCalls).toBe(0);
});

test("physical highlights go dormant across variants and clear only on named layout changes", () => {
  const input = nativePair();
  const alternative = structuredClone(input.layout.layouts[0]!);
  alternative.id = "another";
  alternative.elements = alternative.elements.filter(
    ({ id }) => id !== "encoder-0",
  );
  const compatible = {
    ...structuredClone(input.layout.layouts[0]!),
    id: "compatible",
  };
  input.layout.layouts.push(alternative, compatible);
  const highlights: Highlight[] = [
    {
      id: "right",
      label: "Right space",
      style: "shortcut",
      keys: ["space-right"],
    },
    ...groups,
  ];
  const initial = createState({ ...input, highlights });
  const split = reduceState(initial, {
    type: "setChoice",
    option: "spacebar",
    choice: "split",
  });
  expect(split.state.highlights).toBe(initial.state.highlights);
  expect(
    compileScene(split).elements.find(({ id }) => id === "space-right")
      ?.highlightIds,
  ).toEqual(["right"]);
  const matchingLayout = reduceState(split, {
    type: "setLayout",
    layout: "compatible",
  });
  expect(matchingLayout.state.highlights).toEqual([groups[1]]);
  expect(
    compileScene(matchingLayout).elements.find(({ id }) => id === "k2")
      ?.highlightIds,
  ).toEqual(["return"]);
  assertKeyError(
    () => reduceState(split, { type: "setLayout", layout: "another" }),
    "INCOMPATIBLE_KEYMAP",
    "/layers/0/bindings/4/target",
  );
  const detached = reduceState(split, { type: "replaceKeymap", map: null });
  expect(detached.state.highlights).toBe(split.state.highlights);
  expect(findKeysByBinding(compileScene(detached), { tap: "Enter" })).toEqual(
    [],
  );
  const changed = reduceState(detached, {
    type: "setLayout",
    layout: "another",
  });
  expect(changed.state.highlights).toEqual([groups[1]]);
  expect(changed.state.choices.spacebar).toBe("one");
  expect(changed.appearance).toBe(detached.appearance);
  expect(
    compileScene(changed).elements.every(
      ({ highlightIds }) => highlightIds.length === 0,
    ),
  ).toBe(true);
});

test("serialized snapshots restore derived appearance and caller-owned data stays detached", () => {
  const input = nativePair();
  const highlights = structuredClone(groups);
  const original = createState({
    ...input,
    highlights,
    appearance: { colorMode: "system" },
    systemMode: "dark",
  });
  const saved = structuredClone(original);
  const storedAppearance = {
    ...saved.appearance,
    resolvedColorMode: "light" as const,
  };
  const restored = reduceState(
    { ...saved, appearance: storedAppearance },
    { type: "configure", patch: {} },
  );
  expect(restored).toEqual(original);
  expect(compileScene({ ...saved, appearance: storedAppearance })).toEqual(
    compileScene(original),
  );
  expect(
    reduceState(createModelState(input), {
      type: "setHighlights",
      highlights: groups,
    }).state.highlights,
  ).toEqual(groups);
  const bad = {
    ...saved,
    state: { ...saved.state, highlights: null },
  } as unknown as KeyboardState;
  assertKeyError(
    () => reduceState(bad, { type: "configure", patch: {} }),
    "INVALID_HIGHLIGHT",
    "/highlights",
  );
  for (const object of [
    original,
    original.state,
    original.state.highlights,
    original.state.highlights[0]?.keys,
    original.state.highlights[1]?.query,
    original.appearance.theme.dark.roles.alpha,
  ])
    expect(Object.isFrozen(object)).toBe(true);
  expect(Object.isFrozen(highlights)).toBe(false);
  expect(Object.isFrozen(input.layout)).toBe(false);
  Object.assign(saved.layout.layouts[0]!, { name: "caller edit" });
  expect(restored.layout.layouts[0]?.name).not.toBe("caller edit");
});

test("compileScene preserves explicit focus, hover, press and highlights for a pure host", () => {
  const shared = reduceState(createState(nativePair()), {
    type: "select",
    ids: ["k1"],
  });
  let local = reduceState(shared, { type: "setFocus", id: "k1" });
  local = reduceState(local, { type: "setHover", id: "k1" });
  local = reduceState(local, { type: "setPressed", ids: ["k1"] });
  local = reduceState(local, {
    type: "setHighlights",
    highlights: [
      { id: "example", label: "Host mark", style: "shortcut", keys: ["k1"] },
    ],
  });
  expect(compileScene(local).elements[0]).toMatchObject({
    selected: true,
    focused: true,
    hovered: true,
    pressed: true,
    highlightLabels: ["Host mark"],
  });
  expect(compileScene(shared).elements[0]).toMatchObject({
    selected: true,
    focused: false,
    hovered: false,
    pressed: false,
    highlightLabels: [],
  });
});
