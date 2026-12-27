import { expect, test } from "vitest";
import example from "../../docs/examples/layout.json" with { type: "json" };
import bindings from "../../docs/examples/keymap.json" with { type: "json" };
import expected from "../../docs/examples/expectations.json" with { type: "json" };
import { resolveAppearance, themes } from "../../src/appearance/appearance.js";
import type { AppearanceInput } from "../../src/appearance/appearance.js";
import { pickElement } from "../../src/geometry/pick.js";
import { createState, reduceState } from "../../src/model/view-state.js";
import { validateLayout } from "../../src/model/validate-layout.js";
import { validateKeymap } from "../../src/model/validate-keymap.js";
import { compileScene } from "../../src/scene/compile.js";
import type { Scene } from "../../src/scene/compile.js";
import f01 from "../fixtures/synthetic/f01/macropad.native.json" with { type: "json" };
import f03 from "../fixtures/synthetic/f03/iso.native.json" with { type: "json" };
import f04 from "../fixtures/synthetic/f04/stepped.native.json" with { type: "json" };
import f06 from "../fixtures/synthetic/f06/split.native.json" with { type: "json" };
import f07 from "../fixtures/synthetic/f07/pivot.native.json" with { type: "json" };
import f12 from "../fixtures/synthetic/f12/literal.native.json" with { type: "json" };
import f15 from "../fixtures/synthetic/f15/viewport.native.json" with { type: "json" };
import f17 from "../fixtures/synthetic/f17/overlap.native.json" with { type: "json" };
import synthetic from "../fixtures/synthetic/expectations.json" with { type: "json" };

function parse(input: unknown) {
  const parsed = validateLayout(input);
  if (!parsed.ok) throw new Error(JSON.stringify(parsed.diagnostics));
  return parsed.value;
}

function initial() {
  const layout = parse(example);
  const keymap = validateKeymap(bindings, layout);
  if (!keymap.ok) throw new Error(JSON.stringify(keymap.diagnostics));
  return createState({ layout, keymap: keymap.value });
}

const compileLayout = (source: unknown) =>
  compileScene(createState({ layout: parse(source) }));

function geometry(scene: Scene) {
  return {
    bounds: scene.bounds,
    contentBounds: scene.contentBounds,
    elements: scene.elements.map(
      ({
        id,
        outline,
        transform,
        inverse,
        worldBounds,
        address,
        position,
        encoder,
      }) => ({
        id,
        outline,
        transform,
        inverse,
        worldBounds,
        address,
        position,
        encoder,
      }),
    ),
  };
}

function sameNumbers<K extends string>(
  actual: Readonly<Record<K, number>>,
  values: Readonly<Record<K, number>>,
) {
  expect(Object.keys(actual)).toEqual(Object.keys(values));
  for (const field of Object.keys(values) as K[])
    expect(actual[field]).toBeCloseTo(values[field], 9);
}

test("the walkthrough scene matches its independent complete geometry and paint samples", () => {
  const current = initial();
  const scene = compileScene(current);
  expect(compileScene(current)).toEqual(scene);
  expect(compileScene(structuredClone(current))).toEqual(scene);
  expect(scene).toMatchObject({
    layout: "demo",
    background: expected.scene.background.light,
    diagnostics: [],
    overlays: [],
  });
  sameNumbers(scene.contentBounds!, expected.geometry.contentBounds);
  sameNumbers(scene.bounds, expected.geometry.bounds);
  const [k1, k2, space, encoder] = scene.elements;
  expect(k1).toMatchObject({
    id: "k1",
    kind: "key",
    outline: { type: "rect", w: 1, h: 1 },
    transform: [1, 0, 0, 1, -0.5, 0],
    worldBounds: { minX: -0.5, minY: 0, maxX: 0.5, maxY: 1 },
    interactive: true,
    address: { kind: "matrix", row: 0, col: 0 },
    actions: { tap: "Q", hold: "Ctrl" },
    accessibleName: "Q, Ctrl",
    selected: false,
    pressed: false,
    focused: false,
    hovered: false,
    paint: expected.scene.k1Paint,
  });
  expect(
    k1!.legends.map(({ text, align, color }) => [text, align, color]),
  ).toEqual([
    ["Q", "center", "#202630"],
    ["Ctrl", "center", "#202630"],
  ]);
  k1!.legends.forEach(({ box }, i) =>
    sameNumbers(box, expected.scene.k1Boxes[i]!),
  );
  expect(k2!.outline).toEqual({
    type: "polygon",
    points: expected.geometry.k2LocalContour.map(([x, y]) => ({ x, y })),
  });
  expect(k2!.paint).toMatchObject({ inset: 0, radius: 0, bevel: 0 });
  sameNumbers(k2!.legends[0]!.box, expected.scene.k2Box);
  // ISO extrema come from (0,1), (0,0), (1.5,0), and (1.5,2) after
  // translating by (0.75,0) and rotating 15° about (0.5,0.5).
  const sin = (Math.sqrt(6) - Math.SQRT2) / 4;
  const cos = (Math.sqrt(6) + Math.SQRT2) / 4;
  sameNumbers(k2!.worldBounds, {
    minX: 0.5 + 0.25 * cos - 0.5 * sin,
    minY: 0.5 + 0.25 * sin - 0.5 * cos,
    maxX: 0.5 + 1.75 * cos + 0.5 * sin,
    maxY: 0.5 + 1.75 * sin + 1.5 * cos,
  });
  expect(space).toMatchObject({
    outline: { type: "rect", w: 2, h: 1 },
    transform: [1, 0, 0, 1, -0.5, 2.5],
    worldBounds: { minX: -0.5, minY: 2.5, maxX: 1.5, maxY: 3.5 },
    actions: { tap: "Space" },
  });
  expect(encoder).toMatchObject({
    id: "encoder-0",
    encoder: { kind: "encoder", index: 0 },
    outline: { type: "circle", center: { x: 0.5, y: 0.5 }, radius: 0.5 },
    worldBounds: { minX: 3.5, minY: 0, maxX: 4.5, maxY: 1 },
    actions: { turn: { cw: "Vol+", ccw: "Vol-" } },
    accessibleName: "Vol, Clockwise: Vol+, Counterclockwise: Vol-",
    paint: { fill: "#374353", text: "#FFFFFF" },
  });
  const knobSize = Math.SQRT2 * 0.465 - 0.12;
  const knobOrigin = (1 - knobSize) / 2;
  sameNumbers(encoder!.legends[0]!.box, {
    x: knobOrigin,
    y: knobOrigin,
    w: knobSize,
    h: knobSize,
  });
  expect(Object.isFrozen(scene)).toBe(true);
  expect(Object.isFrozen(scene.elements)).toBe(true);
  expect(Object.isFrozen(k1!.legends[0]!.box)).toBe(true);
  expect(Object.isFrozen(k1!.paint)).toBe(true);
  expect(Object.isFrozen(encoder!.actions!.turn)).toBe(true);
});

test("every paired option and layer compiles in source order with the current logical legends", () => {
  for (const view of expected.views) {
    const choice = reduceState(initial(), {
      type: "setChoice",
      option: "spacebar",
      choice: view.spacebar,
    });
    const scene = compileScene(
      reduceState(choice, { type: "setLayer", layer: view.layer }),
    );
    expect(scene.elements.map(({ id }) => id)).toEqual(view.ids);
    expect(
      scene.elements.map(({ legends }) => legends.map(({ text }) => text)),
    ).toEqual(view.legends);
    for (const {
      point: [x, y],
      ...winners
    } of expected.geometry.picks) {
      expect(pickElement(scene.elements, { x: x!, y: y! })?.id ?? null).toBe(
        winners[view.spacebar as "one" | "split"],
      );
    }
  }
});

test("requested light, dark and system modes resolve without affecting geometry or binding actions", () => {
  const current = initial();
  const light = compileScene(current);
  const dark = compileScene({ ...current, appearance: { colorMode: "dark" } });
  expect(dark.background).toBe(expected.scene.background.dark);
  expect(geometry(dark)).toEqual(geometry(light));
  expect(dark.elements.map(({ actions }) => actions)).toEqual(
    light.elements.map(({ actions }) => actions),
  );
  expect(dark.elements[0]!.paint).toMatchObject({
    fill: "#323A45",
    text: "#F7FAFF",
    focus: "#FFDA72",
  });
  expect(
    compileScene({
      ...current,
      appearance: { colorMode: "system" },
      systemMode: "dark",
    }),
  ).toEqual(dark);
  expect(
    compileScene({ ...current, appearance: { colorMode: "system" } }),
  ).toEqual(light);
  expect(compileScene({ ...current, systemMode: "dark" })).toEqual(light);
  const snapshot = resolveAppearance(
    current.layout,
    { colorMode: "system" },
    "dark",
  );
  expect(snapshot).toMatchObject({
    colorMode: "system",
    resolvedColorMode: "dark",
  });
});

test("source hints, scoped overrides, fill and legend text follow the documented precedence", () => {
  const layout = parse(f04);
  const caps = layout.layouts[0]!.elements[0]!;
  caps.appearance = { ...caps.appearance, role: "accent", fill: "#123456" };
  caps.legends![0]!.color = "#ddecff";
  const current = createState({ layout });
  expect(compileScene(current).elements[0]).toMatchObject({
    paint: { fill: "#123456", text: "#FFFFFF" },
    legends: [{ color: "#DDECFF" }],
    faceHints: { stepped: true, ghost: true },
  });
  const styled = compileScene({
    ...current,
    appearance: {
      overrides: [
        { layout: "fixture", id: "caps", role: "modifier", text: "#131313" },
      ],
    },
  });
  expect(styled.elements[0]).toMatchObject({
    paint: { fill: "#DDE3EB", text: "#131313" },
    legends: [{ color: "#131313" }],
  });
  expect(styled.elements[1]).toMatchObject({
    interactive: false,
    paint: { fill: "#E9EDF2" },
  });
  expect(styled.elements[2]!.faceHints).toEqual({ nub: true });
  expect(layout.layouts[0]!.elements[0]!.legends![0]!.color).toBe("#ddecff");
  const demonstration = initial();
  const appearance: AppearanceInput = {
    overrides: [
      { layout: "demo", id: "space-right", fill: "#111111", text: "#FFFFFF" },
    ],
  };
  expect(compileScene({ ...demonstration, appearance })).toEqual(
    compileScene(demonstration),
  );
  const split = reduceState(demonstration, {
    type: "setChoice",
    option: "spacebar",
    choice: "split",
  });
  expect(
    compileScene({ ...split, appearance }).elements.find(
      ({ id }) => id === "space-right",
    )?.paint.fill,
  ).toBe("#111111");
});

test("keycap effects clamp on narrow bodies and simultaneous states stay visible without expanding bounds", () => {
  const layout = parse(f01);
  layout.layouts[0]!.elements[0]!.shape = { type: "rect", w: 0.05, h: 0.1 };
  let state = createState({ layout });
  const id = layout.layouts[0]!.elements[0]!.id;
  state = reduceState(state, { type: "select", ids: [id] });
  state = reduceState(state, { type: "setPressed", ids: [id] });
  state = reduceState(state, { type: "setFocus", id });
  state = reduceState(state, { type: "setHover", id });
  const theme = {
    ...themes.default,
    light: { ...themes.default.light, background: null },
    metrics: {
      inset: 1,
      strokeWidth: 1,
      radius: 1,
      bevel: 1,
      legendPadding: 1,
    },
  };
  const styled = compileScene({
    ...state,
    appearance: { theme, style: "keycap" },
  });
  const flat = compileScene(state);
  expect(geometry(styled)).toEqual(geometry(flat));
  expect(styled.background).toBeNull();
  expect(styled.elements[0]).toMatchObject({
    selected: true,
    pressed: true,
    focused: true,
    hovered: true,
    paint: {
      inset: 0.025,
      strokeWidth: 0,
      radius: 0,
      bevel: 0,
      focus: "#1243AD",
      selected: "#922D00",
    },
    legends: [{ box: { w: 0, h: 0 } }],
  });
  expect(styled.elements[1]!.paint.bevel).toBe(0);
  expect(
    compileScene({ ...initial(), appearance: { style: "keycap" } }).elements[0]!
      .paint.bevel,
  ).toBe(0.055);
});

test("front anchors reserve a fifth of the region and multiline slots clip visually while retaining the full name", () => {
  const layout = parse(f12);
  const key = layout.layouts[0]!.elements[0]!;
  key.shape = { type: "rect", w: 1, h: 1 };
  key.legends = [
    { text: "Literal <&\n第二\nThird", anchor: "center", size: 0.1 },
    { text: "Front", anchor: "front-right" },
  ];
  const element = compileLayout(layout).elements[0]!;
  expect(element.accessibleName).toBe("Literal <&\n第二\nThird, Front");
  expect(
    element.legends.map(({ text, align, maxLines }) => [text, align, maxLines]),
  ).toEqual([
    ["Literal <&", "center", 1],
    ["第二", "center", 1],
    ["Front", "right", 1],
  ]);
  [
    { x: 0.095, y: 0.299, w: 0.81, h: 0.12 },
    { x: 0.095, y: 0.419, w: 0.81, h: 0.12 },
    { x: 0.635, y: 0.743, w: 0.27, h: 0.162 },
  ].forEach((box, index) => sameNumbers(element.legends[index]!.box, box));
});

test("large finite native font sizes still produce finite clipped line boxes", () => {
  const layout = parse(f01);
  layout.layouts[0]!.elements[0]!.legends = [
    { anchor: "center", text: "A\nB", size: Number.MAX_VALUE },
  ];
  const { legends } = compileLayout(layout).elements[0]!;
  expect(legends).toHaveLength(2);
  sameNumbers(legends[0]!.box, { x: 0.095, y: 0.095, w: 0.81, h: 0.405 });
  sameNumbers(legends[1]!.box, { x: 0.095, y: 0.5, w: 0.81, h: 0.405 });
});

test("incomplete inactive palettes, invalid overrides and metrics report appearance paths", () => {
  const current = initial();
  const { light, dark } = themes.default;
  const { encoder: _, ...roles } = dark.roles;
  const invalid = [
    [
      { theme: { ...themes.default, dark: { ...dark, roles } } },
      "/appearance/theme/dark/roles/encoder",
    ],
    [
      { theme: { ...themes.default, shared: light } },
      "/appearance/theme/shared",
    ],
    [
      {
        theme: {
          ...themes.default,
          dark: {
            ...dark,
            highlights: { ...dark.highlights, extra: dark.highlights.shortcut },
          },
        },
      },
      "/appearance/theme/light/highlights/extra",
    ],
    [
      { theme: { ...themes.default, metrics: { fontSize: 0 } } },
      "/appearance/theme/metrics/fontSize",
    ],
    [
      { theme: { ...themes.default, metrics: { inset: Infinity } } },
      "/appearance/theme/metrics/inset",
    ],
    [
      { theme: { ...themes.default, metrics: { bevel: 1.01 } } },
      "/appearance/theme/metrics/bevel",
    ],
    [{ style: "skeuo" }, "/appearance/style"],
    [{ colorMode: "auto" }, "/appearance/colorMode"],
    [
      { overrides: [{ layout: "demo", id: "absent" }] },
      "/appearance/overrides/0/id",
    ],
    [
      { overrides: [{ layout: "demo", id: "k1", fill: "red" }] },
      "/appearance/overrides/0/fill",
    ],
    [
      { overrides: [{ layout: "demo", id: "k1", fill: "#00ff00\n" }] },
      "/appearance/overrides/0/fill",
    ],
    [
      {
        overrides: [
          { layout: "demo", id: "k1" },
          { layout: "demo", id: "k1" },
        ],
      },
      "/appearance/overrides/1/id",
    ],
  ] as const;
  for (const [appearance, path] of invalid) {
    expect(() =>
      compileScene({ ...current, appearance: appearance as AppearanceInput }),
    ).toThrow(
      expect.objectContaining({
        code: "INVALID_APPEARANCE",
        diagnostics: [expect.objectContaining({ path })],
      }),
    );
  }
});

test("appearance inputs are detached, case-normalized and rejected before accessor execution", () => {
  const layout = initial().layout;
  const theme = structuredClone(themes.default);
  const source = {
    theme: { ...theme, light: { ...theme.light, background: "#aabbcc" } },
  };
  const appearance = resolveAppearance(layout, source);
  source.theme.light.background = "#111111";
  expect(appearance.theme.light.background).toBe("#AABBCC");
  expect(Object.isFrozen(appearance.theme.light.roles.alpha)).toBe(true);
  let reads = 0;
  const malformed = {
    get theme() {
      reads++;
      return theme;
    },
  };
  expect(() => resolveAppearance(layout, malformed)).toThrow(
    expect.objectContaining({
      code: "INVALID_APPEARANCE",
      diagnostics: [expect.objectContaining({ path: "/appearance/theme" })],
    }),
  );
  expect(reads).toBe(0);
});

test("contrast warnings use final visual legend colors and preserve paint", () => {
  const current = initial();
  const scene = compileScene({
    ...current,
    appearance: {
      overrides: [
        { layout: "demo", id: "k1", fill: "#777777", text: "#777777" },
      ],
    },
  });
  expect(scene.diagnostics).toEqual([
    expect.objectContaining({
      code: "LOW_CONTRAST",
      severity: "warning",
      elementId: "k1",
    }),
  ]);
  expect(scene.elements[0]!.paint.fill).toBe("#777777");
  expect(scene.elements[0]!.legends[0]!.color).toBe("#777777");
});

test("a thin concavity remains inside the legend box and outside the physical outline", () => {
  const layout = parse(f03);
  const enter = layout.layouts[0]!.elements[0]!;
  enter.pose = { x: 0, y: 0 };
  const contour = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0.51, 1],
    [0.51, 0.25],
    [0.49, 0.25],
    [0.49, 1],
    [0, 1],
  ].map(([x, y]) => ({ x: x!, y: y! }));
  enter.shape = { type: "polygon", points: contour };
  enter.legends = [{ text: "Enter", anchor: "center" }];
  const scene = compileLayout(layout);
  const element = scene.elements[0]!;
  expect(element.outline).toEqual({ type: "polygon", points: contour });
  expect(element.paint).toMatchObject({ radius: 0, inset: 0, bevel: 0 });
  sameNumbers(element.legends[0]!.box, { x: 0.06, y: 0.06, w: 0.88, h: 0.88 });
  expect(pickElement(scene.elements, { x: 0.5, y: 0.5 })).toBeNull();
  expect(pickElement(scene.elements, { x: 0.49, y: 0.5 })?.id).toBe("enter");
});

test("independent fixture scenes preserve draw order, bounds, warnings and physical picks", () => {
  for (const [fixture, authored] of [
    [f01, synthetic.f01],
    [f03, synthetic.f03],
    [f06, synthetic.f06],
    [f07, synthetic.f07],
    [f17, synthetic.f17],
  ] as const) {
    const scene = compileLayout(fixture);
    const [minX, minY, maxX, maxY] = authored.contentBounds;
    sameNumbers(scene.contentBounds!, {
      minX: minX!,
      minY: minY!,
      maxX: maxX!,
      maxY: maxY!,
    });
    if ("picks" in authored) {
      for (const {
        world: [x, y],
        id,
      } of authored.picks) {
        expect(pickElement(scene.elements, { x: x!, y: y! })?.id ?? null).toBe(
          id,
        );
      }
    }
  }
  const scene = compileLayout(f17);
  expect(scene.elements.map(({ id }) => id)).toEqual(synthetic.f17.drawOrder);
  expect(scene.diagnostics).toEqual([
    expect.objectContaining({ code: "OVERLAP", elementId: "knob" }),
  ]);
  const initial = createState({ layout: parse(f15) });
  for (const fixture of synthetic.f15.views) {
    const scene = compileScene(
      reduceState(initial, { type: "setLayout", layout: fixture.layout }),
    );
    const [minX, minY, maxX, maxY] = fixture.bounds;
    sameNumbers(scene.bounds, {
      minX: minX!,
      minY: minY!,
      maxX: maxX!,
      maxY: maxY!,
    });
    expect(scene.elements.map(({ id }) => id)).toEqual(fixture.ids);
    if (fixture.contentBounds === null) {
      expect(scene.contentBounds).toBeNull();
    } else {
      const [minX, minY, maxX, maxY] = fixture.contentBounds;
      sameNumbers(scene.contentBounds!, {
        minX: minX!,
        minY: minY!,
        maxX: maxX!,
        maxY: maxY!,
      });
    }
    const [x, y] = fixture.pick;
    expect(pickElement(scene.elements, { x: x!, y: y! })?.id ?? null).toBe(
      fixture.id,
    );
    if (fixture.paddedOnly) {
      const [x, y] = fixture.paddedOnly;
      expect(pickElement(scene.elements, { x: x!, y: y! })).toBeNull();
    }
  }
});
