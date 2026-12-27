import { expect, test } from "vitest";
import type { KeymapDocument, LayoutDocument } from "../../src/model/types.js";
import { createState, reduceState } from "../../src/model/view-state.js";
import { pickElement } from "../../src/geometry/pick.js";
import { applyPoint, invert } from "../../src/geometry/affine.js";
import { fitViewport } from "../../src/geometry/viewport.js";
import { compileScene } from "../../src/scene/compile.js";
import type { Scene } from "../../src/scene/compile.js";
import expected from "../fixtures/synthetic/expectations.json" with { type: "json" };
import { desktop } from "../fixtures/synthetic/f20/desktop.js";
import { alice } from "../fixtures/synthetic/f22/alice.js";
import { forty } from "../fixtures/synthetic/f23/forty.js";
import { jis } from "../fixtures/synthetic/f24/jis.js";
import { encoders } from "../fixtures/synthetic/f25/encoders.js";
import { portrait } from "../fixtures/synthetic/f27/portrait.js";

function state(layout: LayoutDocument, keymap?: KeymapDocument) {
  return createState({ layout, ...(keymap ? { keymap } : {}) });
}

function numbers(actual: readonly number[], expected: readonly number[]) {
  expect(actual).toHaveLength(expected.length);
  actual.forEach((value, index) =>
    expect(value).toBeCloseTo(expected[index]!, 8),
  );
}

function checkFixture(
  scene: Scene,
  expected: {
    count: number;
    contentBounds: readonly number[];
    picks: readonly { world: readonly number[]; id: string | null }[];
  },
) {
  expect(scene.diagnostics).toEqual([]);
  expect(scene.elements).toHaveLength(expected.count);
  expect(scene.contentBounds).not.toBeNull();
  numbers(Object.values(scene.contentBounds!), expected.contentBounds);
  for (const {
    world: [x, y],
    id,
  } of expected.picks) {
    expect(
      pickElement(scene.elements, { x: x!, y: y! })?.id ?? null,
      `${x}, ${y}`,
    ).toBe(id);
  }
}

test.each(["ansi", "iso"] as const)(
  "F20 %s has the authored dimensions, clusters and picks",
  (variant) => {
    const layout = desktop(variant);
    const snapshot = compileScene(state(layout));
    const fixture = expected.f20[variant];
    checkFixture(snapshot, fixture);
    const groups = layout.layouts[0]!.elements.reduce<Record<string, number>>(
      (counts, { group }) => {
        counts[group!] = (counts[group!] ?? 0) + 1;
        return counts;
      },
      {},
    );
    expect(groups).toEqual(fixture.clusters);
    for (const [id, minY, maxY] of [
      ["pad-plus", 2.5, 4.5],
      ["pad-enter", 4.5, 6.5],
    ] as const) {
      const key = snapshot.elements.find((element) => element.id === id)!;
      expect(key.worldBounds).toEqual({ minX: 22, minY, maxX: 23, maxY });
    }
    const enter = snapshot.elements.find(({ id }) => id === "enter")!;
    expect(enter.outline.type).toBe(variant === "iso" ? "polygon" : "rect");
  },
);

test("F21 removes only the 17 ANSI numpad keys and keeps original addresses and geometry", () => {
  const ansi = desktop("ansi");
  const tkl = desktop("tkl");
  const original = ansi.layouts[0]!.elements;
  const remaining = tkl.layouts[0]!.elements;
  expect(remaining).toEqual(original.filter(({ group }) => group !== "numpad"));
  const scene = compileScene(state(tkl));
  checkFixture(scene, expected.f21);
  const ansiBodies = compileScene(state(ansi)).elements;
  expect(scene.elements).toEqual(ansiBodies.slice(0, 87));
  expect(scene.elements.at(-1)?.position).toEqual({
    kind: "position",
    layout: "main",
    index: 86,
  });
});

test("F26 translates the ANSI numpad left and preserves every other field and position in the draw order", () => {
  const ansi = desktop("ansi").layouts[0]!.elements;
  const southpaw = desktop("southpaw");
  checkFixture(compileScene(state(southpaw)), expected.f26);
  const shifted = ansi.map((element) =>
    element.group === "numpad"
      ? {
          ...element,
          pose: {
            ...element.pose,
            x: element.pose.x + expected.f26.numpadShiftX,
          },
        }
      : element,
  );
  expect(southpaw.layouts[0]!.elements).toEqual(shifted);
  const plus = southpaw.layouts[0]!.elements.find(
    ({ id }) => id === "pad-plus",
  );
  expect(plus).toMatchObject({
    address: { kind: "matrix", row: 3, col: 22 },
    position: { kind: "position", layout: "main", index: 94 },
  });
});

function geometry(scene: Scene) {
  return scene.elements.map(
    ({ id, outline, transform, worldBounds, inverse }) => ({
      id,
      outline,
      transform,
      worldBounds,
      inverse,
    }),
  );
}

test("F22 keeps two transformed B keys distinct and both outer columns fixed", () => {
  const { layout, keymap } = alice();
  const current = state(layout, keymap);
  const scene = compileScene(current);
  checkFixture(scene, expected.f22);
  const keys = scene.elements.filter(({ legends }) =>
    legends.some(({ text }) => text === "B"),
  );
  expect(keys.map(({ id, actions }) => [id, actions?.tap])).toEqual(
    expected.f22.bIds.map((id) => [id, expected.f22.bTap]),
  );
  for (const { id, transform } of scene.elements.filter(({ id }) =>
    id.includes("-outer-"),
  )) {
    expect(transform.slice(0, 4), id).toEqual([1, 0, 0, 1]);
  }
  const alternate = compileScene(
    reduceState(current, { type: "setLayer", layer: "alternate" }),
  );
  expect(geometry(alternate)).toEqual(geometry(scene));
  const disabled = alternate.elements.find(
    ({ id }) => id === expected.f22.disabledId,
  );
  expect(disabled).toMatchObject({
    actions: { disabled: true },
    legends: [],
    accessibleName: "Disabled",
  });
  expect(
    alternate.elements.find(({ id }) => id === expected.f22.bIds[0])?.actions,
  ).toEqual({ tap: expected.f22.bTap });
});

test("F23 overlays digits on the first of four short rows without changing shape or pose", () => {
  const { layout, keymap } = forty();
  const current = state(layout, keymap);
  const scene = compileScene(current);
  checkFixture(scene, expected.f23);
  const rows = [0, 1, 2, 3].map((y) =>
    scene.elements.filter(({ worldBounds }) => worldBounds.minY === y),
  );
  expect(rows.map((row) => row.length)).toEqual(expected.f23.rowCounts);
  expect(rows[0]!.map(({ legends }) => legends[0]!.text)).toEqual(
    expected.f23.base,
  );
  expect(
    scene.elements.some(({ legends }) =>
      legends.some(({ text }) => /^\d$/.test(text)),
    ),
  ).toBe(false);
  const digits = compileScene(
    reduceState(current, { type: "setLayer", layer: "digits" }),
  );
  expect(geometry(digits)).toEqual(geometry(scene));
  const digitKeys = digits.elements.filter(
    ({ worldBounds }) => worldBounds.minY === 0,
  );
  expect(digitKeys.map(({ legends }) => legends[0]!.text)).toEqual(
    expected.f23.digits,
  );
  expect(digitKeys.map(({ actions }) => actions?.tap)).toEqual(
    expected.f23.digits,
  );
});

test("F25 changes one turn direction and preserves both pushes and the other encoder", () => {
  const { layout, keymap } = encoders();
  const current = state(layout, keymap);
  const scene = compileScene(current);
  checkFixture(scene, expected.f25);
  const alternate = compileScene(
    reduceState(current, { type: "setLayer", layer: "alternate" }),
  );
  expect(geometry(alternate)).toEqual(geometry(scene));
  for (const {
    id,
    matrix: [row, col],
    index,
    push,
    cw,
    ccw,
    alternateCw,
  } of expected.f25.encoders) {
    const body = scene.elements.find((element) => element.id === id);
    expect(body).toMatchObject({
      kind: "encoder",
      address: { kind: "matrix", row, col },
      encoder: { kind: "encoder", index },
      actions: { tap: push, turn: { cw, ccw } },
    });
    expect(
      alternate.elements.find((element) => element.id === id)?.actions,
    ).toEqual({ tap: push, turn: { cw: alternateCw, ccw } });
  }
});

test("F24 keeps the short space between conversion keys and gives each Japanese legend its own binding", () => {
  const { layout, keymap } = jis();
  const physical = compileScene(state(layout));
  const mapped = compileScene(state(layout, keymap));
  checkFixture(mapped, expected.f24);
  expect(geometry(mapped)).toEqual(geometry(physical));
  const space = mapped.elements.find(({ id }) => id === "space");
  expect(space?.worldBounds).toEqual({
    minX: 2.25,
    minY: 2,
    maxX: 4.75,
    maxY: 3,
  });
  for (const {
    id,
    matrix: [row, col],
    legend,
    tap,
  } of expected.f24.bottomAssignments) {
    expect(
      physical.elements
        .find((key) => key.id === id)
        ?.legends.map(({ text }) => text),
    ).toEqual([legend]);
    expect(mapped.elements.find((key) => key.id === id)).toMatchObject({
      address: { kind: "matrix", row, col },
      legends: [{ text: legend }],
      actions: { tap },
      accessibleName: legend,
    });
  }
});

test("F27 fits height first, leaves both side margins inert and preserves portrait export proportions", () => {
  const scene = compileScene(state(portrait()));
  const fixture = expected.f27;
  checkFixture(scene, fixture);
  numbers(Object.values(scene.bounds), fixture.bounds);
  const [width, height] = fixture.hostCssPx;
  const fit = fitViewport(scene.bounds, { width: width!, height: height! })!;
  numbers(fit, fixture.fit);
  const inverse = invert(fit)!;
  for (const {
    point: [x, y],
    id,
  } of fixture.picksCssPx) {
    const world = applyPoint(inverse, { x: x!, y: y! });
    expect(pickElement(scene.elements, world)?.id ?? null).toBe(id);
  }
  const { minX, minY, maxX, maxY } = scene.bounds;
  numbers([(maxX - minX) * 120, (maxY - minY) * 120], fixture.exportAt120);
});
