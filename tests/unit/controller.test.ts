import { expect, test } from "vitest";
import layout from "../../docs/examples/layout.json" with { type: "json" };
import keymap from "../../docs/examples/keymap.json" with { type: "json" };
import { parseKeymap, parseNative } from "../../src/adapters/index.js";
import { createKeyboard } from "../../src/controller/index.js";
import { themes } from "../../src/core/index.js";

function pair() {
  const physical = parseNative(layout);
  if (!physical.ok) throw new Error("Invalid paired layout");
  const logical = parseKeymap(keymap, physical.value);
  if (!logical.ok) throw new Error("Invalid paired keymap");
  return { layout: physical.value, keymap: logical.value };
}

const failure = (code: string, path: string) =>
  expect.objectContaining({
    code,
    diagnostics: [expect.objectContaining({ path })],
  });

test("createKeyboard exposes immutable ordered metadata, labels and historical snapshots", () => {
  const input = pair();
  input.layout.layouts.push({
    id: "other",
    elements: structuredClone(input.layout.layouts[0]!.elements).filter(
      ({ when }) => !when,
    ),
  });
  const keyboard = createKeyboard(input);
  const initial = keyboard.getSnapshot();
  expect(initial.revision).toBe(0);
  expect(keyboard.getLayers()).toBe(initial.layers);
  expect(initial.layers).toEqual([
    { id: "base", name: "Base" },
    { id: "nav", name: "Navigation" },
  ]);
  expect(initial.layouts).toEqual([
    { id: "demo", name: "Demo", options: input.layout.layouts[0]!.options },
    { id: "other", name: "other", options: [] },
  ]);
  for (const value of [
    initial,
    initial.state,
    initial.layers,
    initial.layers[0],
    initial.layouts,
    initial.layouts[0]?.options[0]?.choices[0],
    initial.scene.elements[0]?.paint,
  ]) {
    expect(Object.isFrozen(value)).toBe(true);
  }
  input.layout.layouts[0]!.options![0]!.choices[0]!.label = "External mutation";
  expect(initial.layouts[0]?.options[0]?.choices[0]?.label).toBe("2u");
  keyboard.previousLayer();
  expect(keyboard.getLayer()).toBe("nav");
  keyboard.nextLayer();
  expect(keyboard.getLayer()).toBe("base");
  keyboard.replaceKeymap(null);
  const detached = keyboard.getSnapshot();
  keyboard.nextLayer();
  keyboard.previousLayer();
  expect(keyboard.getSnapshot()).toBe(detached);
  expect(keyboard.getLayer()).toBeUndefined();
  expect(keyboard.getLayers()).toEqual([]);
  expect(detached.scene.elements[0]?.accessibleName).toBe("Q");
  keyboard.setLayout("other");
  expect(keyboard.getSnapshot().state.layout).toBe("other");
  expect(initial.scene.elements[0]?.accessibleName).toBe("Q, Ctrl");
});

test("replaceKeymap refreshes live legends and preserves selection and rollback", () => {
  const input = pair();
  const keyboard = createKeyboard({ ...input, layer: "nav" });
  keyboard.select(["k1"]);
  const initial = keyboard.getSnapshot();
  const notices: number[] = [];
  keyboard.subscribe((next) => notices.push(next.revision));
  keyboard.setLayer("nav");
  keyboard.replaceKeymap(structuredClone(input.keymap));
  expect(keyboard.getSnapshot()).toBe(initial);
  expect(notices).toEqual([]);
  const replacement = structuredClone(input.keymap);
  replacement.layers[1]!.bindings[0]!.legends = [
    { text: "Top", anchor: "center" },
  ];
  keyboard.replaceKeymap(replacement);
  const edited = keyboard.getSnapshot();
  expect(notices).toEqual([initial.revision + 1]);
  expect(edited.state).toBe(initial.state);
  expect(edited.scene.elements[0]).toMatchObject({
    accessibleName: "Top",
    selected: true,
    focused: false,
  });
  replacement.layers[1]!.bindings[0]!.legends![0]!.text = "Uncommitted edit";
  expect(edited.scene.elements[0]?.accessibleName).toBe("Top");
  expect(initial.scene.elements[0]?.accessibleName).toBe("Home");
  const invalid = structuredClone(input.keymap);
  invalid.layers[1]!.bindings[0]!.target = { kind: "matrix", row: 1, col: 99 };
  expect(() => keyboard.replaceKeymap(invalid)).toThrow(
    failure("UNKNOWN_TARGET", "/layers/1/bindings/0/target"),
  );
  expect(keyboard.getSnapshot()).toBe(edited);
  expect(notices).toHaveLength(1);
  keyboard.replaceKeymap(input.keymap);
  expect(keyboard.getSnapshot().scene.elements[0]?.accessibleName).toBe("Home");
  keyboard.replaceKeymap({
    ...input.keymap,
    layers: [input.keymap.layers[0]!],
  });
  expect(keyboard.getLayer()).toBe("base");
  const single = keyboard.getSnapshot();
  keyboard.nextLayer();
  keyboard.previousLayer();
  expect(keyboard.getSnapshot()).toBe(single);
});

test.each(["flat", "keycap"])(
  'configure rejects the former "%s" style without committing layer or mode changes',
  (style) => {
    const keyboard = createKeyboard({ ...pair(), layer: "nav" });
    const initial = keyboard.getSnapshot();
    const notices: number[] = [];
    keyboard.subscribe((next) => notices.push(next.revision));
    const appearance = { colorMode: "dark" as const, style };
    expect(() => keyboard.configure({ layer: "base", appearance })).toThrow(
      failure("INVALID_APPEARANCE", "/appearance/style"),
    );
    expect(keyboard.getSnapshot()).toBe(initial);
    expect(notices).toEqual([]);
  },
);

test("createKeyboard rejects obsolete transient options and exposes only shared state", () => {
  const input = pair();
  for (const field of [
    "highlights",
    "focused",
    "hovered",
    "pressed",
    "state",
  ]) {
    expect(() => createKeyboard({ ...input, [field]: [] })).toThrow(
      failure("INVALID_INPUT", `/${field}`),
    );
  }
  const keyboard = createKeyboard(input);
  expect(keyboard.getSnapshot().state).toEqual({
    layout: "demo",
    choices: { spacebar: "one" },
    layer: "base",
    selected: [],
  });
  for (const method of ["setHighlights", "setFocus", "setHover", "setPressed"])
    expect(method in keyboard).toBe(false);
  const initial = keyboard.getSnapshot();
  const obsolete = { layer: "nav", highlights: [] };
  expect(() => keyboard.configure(obsolete)).toThrow(
    failure("INVALID_INPUT", "/highlights"),
  );
  expect(keyboard.getSnapshot()).toBe(initial);
});

test("configure commits once, normalizes equivalent themes and remembers silent system mode changes", () => {
  const keyboard = createKeyboard(pair());
  const initial = keyboard.getSnapshot();
  const notices: number[] = [];
  keyboard.subscribe((next) => notices.push(next.revision));
  keyboard.configure({});
  keyboard.setSystemMode("dark");
  expect(keyboard.getSnapshot()).toBe(initial);
  expect(notices).toEqual([]);
  keyboard.configure({ layer: "nav", appearance: { colorMode: "system" } });
  expect(keyboard.getSnapshot().appearance.resolvedColorMode).toBe("dark");
  expect(notices).toEqual([1]);
  keyboard.setColorMode("light");
  const theme = structuredClone(themes.default);
  Object.assign(theme.light.roles.alpha, { fill: "#ABCDEF" });
  keyboard.setTheme(theme);
  const styled = keyboard.getSnapshot();
  expect(styled.appearance).toMatchObject({
    colorMode: "light",
    theme: { id: themes.default.id },
  });
  expect(styled.scene.elements[0]?.paint.fill).toBe("#ABCDEF");
  expect(notices).toEqual([1, 2, 3]);
  Object.assign(theme.light.roles.alpha, { fill: "#abcdef" });
  keyboard.setTheme(theme);
  expect(keyboard.getSnapshot()).toBe(styled);
});

test("subscriber errors are reported after ordered delivery; reentrant writes cannot commit", () => {
  const keyboard = createKeyboard(pair());
  const delivered: string[] = [];
  const thrown = new Error("listener failed");
  const unsubscribe = keyboard.subscribe((next) => {
    expect(keyboard.getSnapshot()).toBe(next);
    expect(() => keyboard.setLayer("base")).toThrow(
      expect.objectContaining({ code: "INVALID_LIFECYCLE" }),
    );
    expect(() => keyboard.dispose()).toThrow(
      expect.objectContaining({ code: "INVALID_LIFECYCLE" }),
    );
    delivered.push("first");
    throw thrown;
  });
  const second = keyboard.subscribe((next) =>
    delivered.push(`second:${next.revision}`),
  );
  expect(delivered).toEqual([]);
  expect(() => keyboard.setLayer("nav")).toThrow(
    expect.objectContaining({ errors: [thrown] }),
  );
  expect(delivered).toEqual(["first", "second:1"]);
  expect(keyboard.getLayer()).toBe("nav");
  unsubscribe();
  unsubscribe();
  keyboard.setLayer("base");
  expect(delivered).toEqual(["first", "second:1", "second:2"]);
  keyboard.dispose();
  keyboard.dispose();
  second();
  for (const action of [
    () => keyboard.subscribe(() => {}),
    () => keyboard.setLayer("base"),
    () => keyboard.exportScene(),
  ]) {
    expect(action).toThrow(
      expect.objectContaining({ code: "INVALID_LIFECYCLE" }),
    );
  }
  expect(keyboard.getSnapshot().revision).toBe(2);
});

test("exportScene is clean by default and can include only shared selection", () => {
  const keyboard = createKeyboard(pair());
  keyboard.select(["k1"]);
  const initial = keyboard.getSnapshot();
  for (const includeInteractionState of [false, true]) {
    const scene = keyboard.exportScene({ includeInteractionState });
    expect(scene.elements[0]).toMatchObject({
      selected: includeInteractionState,
      pressed: false,
      hovered: false,
      focused: false,
      highlightLabels: [],
    });
  }
  const obsolete = { includeInteractionState: true, includeHighlights: true };
  expect(() => keyboard.exportScene(obsolete)).toThrow(
    failure("INVALID_INPUT", "/includeHighlights"),
  );
  const clean = keyboard.exportScene();
  expect(clean).toEqual(createKeyboard(pair()).getSnapshot().scene);
  expect(keyboard.getSnapshot()).toBe(initial);
  keyboard.setChoice("spacebar", "split");
  keyboard.dispose();
  expect(clean.elements.map(({ id }) => id)).toEqual([
    "k1",
    "k2",
    "space",
    "encoder-0",
  ]);
});
