import { expect, test } from "vitest";
import layout from "../../docs/examples/layout.json" with { type: "json" };
import map from "../../docs/examples/keymap.json" with { type: "json" };
import expected from "../../docs/examples/expectations.json" with { type: "json" };
import { applyPoint } from "../../src/geometry/affine.js";
import { resolveGeometry } from "../../src/geometry/resolve.js";
import type { Viewport, ViewportAction } from "../../src/geometry/viewport.js";
import {
  createViewport,
  pickViewportElement,
  reconcileViewport,
  resolveViewport,
  updateViewport,
  visibleViewportElements,
} from "../../src/geometry/viewport.js";
import { createState, reduceState } from "../../src/model/view-state.js";
import { validateLayout } from "../../src/model/validate-layout.js";
import { validateKeymap } from "../../src/model/validate-keymap.js";
import { compileScene } from "../../src/scene/compile.js";
import type { Scene } from "../../src/scene/compile.js";
import iso from "../fixtures/synthetic/f03/iso.native.json" with { type: "json" };
import empty from "../fixtures/synthetic/f15/viewport.native.json" with { type: "json" };
import overlap from "../fixtures/synthetic/f17/overlap.native.json" with { type: "json" };

const fixture = expected.viewport;
const point = ([x, y]: readonly number[]) => ({ x: x!, y: y! });
const size = { width: fixture.hostCssPx[0]!, height: fixture.hostCssPx[1]! };
const context = (scene: Scene) => ({ ...scene, size });

function parse(input: unknown) {
  const result = validateLayout(input);
  if (!result.ok) throw new Error(JSON.stringify(result.diagnostics));
  return result.value;
}

function pair() {
  const parsed = parse(layout);
  const resolved = validateKeymap(map, parsed);
  if (!resolved.ok) throw new Error(JSON.stringify(resolved.diagnostics));
  const current = createState({ layout: parsed, keymap: resolved.value });
  return reduceState(current, {
    type: "setChoice",
    option: "spacebar",
    choice: fixture.spacebar,
  });
}

function numbers(actual: readonly number[], authored: readonly number[]) {
  expect(actual).toHaveLength(authored.length);
  actual.forEach((value, index) =>
    expect(value).toBeCloseTo(authored[index]!, 8),
  );
}

function resolved(view: Viewport, scene: Scene) {
  return resolveViewport(view, scene.bounds, size)!;
}

function pick(view: Viewport, scene: Scene, x: number, y: number) {
  return (
    pickViewportElement(view, resolved(view, scene), context(scene), { x, y })
      ?.id ?? null
  );
}

test("F28 zoom and pan preserve the anchor and F29 picks the last allowed key on a shared edge", () => {
  const scene = compileScene(pair());
  const current = createViewport();
  numbers(resolved(current, scene).matrix, fixture.fit);
  const zoomed = updateViewport(
    current,
    { type: "setZoom", zoom: fixture.zoom, anchor: point(fixture.anchorCssPx) },
    context(scene),
  );
  const anchor = applyPoint(
    resolved(zoomed, scene).matrix,
    point(fixture.worldPoint),
  );
  numbers([anchor.x, anchor.y], fixture.anchorCssPx);
  // The unpanned tx/ty are the documented after-pan translations minus (10, -5).
  numbers(resolved(zoomed, scene).matrix, [200, 0, 0, 200, 15, -285]);
  const pan = point(fixture.panByCssPx);
  const panned = updateViewport(
    zoomed,
    { type: "panBy", dx: pan.x, dy: pan.y },
    context(scene),
  );
  numbers(resolved(panned, scene).matrix, fixture.afterPan);
  const css = point(fixture.pickCssPx);
  expect(pick(panned, scene, css.x, css.y)).toBe(fixture.pick);
  const isolated = updateViewport(
    panned,
    { type: "setVisibleKeys", ids: [...fixture.isolated, ...fixture.isolated] },
    context(scene),
  );
  expect(isolated.visibleKeys).toEqual(fixture.isolated);
  numbers(resolved(isolated, scene).matrix, fixture.afterPan);
  expect(pick(isolated, scene, css.x, css.y)).toBe(fixture.isolatedPick);
  expect(pick(isolated, scene, css.x + 0.01, css.y)).toBeNull();
  const none = updateViewport(
    isolated,
    { type: "setVisibleKeys", ids: [] },
    context(scene),
  );
  expect(
    visibleViewportElements(none, resolved(none, scene), scene.elements),
  ).toEqual([]);
  expect(pick(none, scene, css.x, css.y)).toBeNull();
  const restored = updateViewport(
    none,
    { type: "setVisibleKeys", ids: null },
    context(scene),
  );
  expect(pick(restored, scene, css.x, css.y)).toBe(fixture.pick);
  expect(Object.isFrozen(isolated.visibleKeys)).toBe(true);
  expect(Object.isFrozen(isolated.pan)).toBe(true);
  expect(Object.isFrozen(resolved(isolated, scene).inverse)).toBe(true);
});

test("fitting both spaces leaves the host letterbox available until a hard crop is applied", () => {
  const scene = compileScene(pair());
  const current = createViewport();
  const fitted = updateViewport(
    current,
    { type: "fitKeys", ids: ["space-left", "space-right"], padding: 0 },
    context(scene),
  );
  expect(fitted.frame).toEqual(fixture.crop);
  expect(fitted.crop).toBeUndefined();
  numbers(resolved(fitted, scene).matrix, [265, 0, 0, 265, 132.5, -605]);
  const cropped = updateViewport(
    fitted,
    { type: "cropTo", bounds: fixture.crop },
    context(scene),
  );
  expect(resolved(cropped, scene).clip).toEqual(fixture.crop);
  expect(
    visibleViewportElements(
      cropped,
      resolved(cropped, scene),
      scene.elements,
    ).map(({ id }) => id),
  ).toEqual(["space-left", "space-right"]);
  expect(pick(cropped, scene, 265, 28)).toBeNull();
  expect(pick(cropped, scene, -1, 200)).toBeNull();
  expect(pick(cropped, scene, 531, 200)).toBeNull();
  const narrow = { ...fixture.crop, minY: 2.75, maxY: 3.25 };
  const trim = updateViewport(
    fitted,
    { type: "cropTo", bounds: narrow },
    context(scene),
  );
  const { crop: _, ...unclipped } = trim;
  expect(pick(unclipped, scene, 265, 65)).toBe("space-right");
  expect(pick(trim, scene, 265, 65)).toBeNull();
  const refit = updateViewport(
    trim,
    { type: "fitKeys", ids: ["space-left"] },
    context(scene),
  );
  expect(refit.crop).toBeUndefined();
  expect(refit.frame).toEqual({
    minX: -0.65,
    minY: 2.35,
    maxX: 0.65,
    maxY: 3.65,
  });
});

// At 200 × 100, height limits fit to 100/3.8. The shared edge at
// (0.5, 3) is (-1.5, 1.25) from the authored padded frame center (2,1.75).
const independentAnchor = {
  x: 100 - 1.5 * (100 / 3.8),
  y: 50 + 1.25 * (100 / 3.8),
};
test.each([
  [201, 161, 3.8, undefined],
  [204, 344, 3.8, undefined],
  [341, 601, 3.8, undefined],
  [200, 100, 2, independentAnchor],
  [200, 100, 3.8, independentAnchor],
] as const)(
  "a shared edge survives anchored zoom at %i × %i with factor %s",
  (width, height, zoom, authoredAnchor) => {
    const scene = compileScene(pair());
    const ctx = { ...scene, size: { width, height } };
    const initial = createViewport();
    const fit = resolveViewport(initial, scene.bounds, ctx.size)!;
    const anchor = authoredAnchor ?? applyPoint(fit.matrix, { x: 0.5, y: 3 });
    const zoomed = updateViewport(
      initial,
      { type: "setZoom", zoom, anchor },
      ctx,
    );
    const panned = updateViewport(
      zoomed,
      { type: "panBy", dx: 10, dy: -5 },
      ctx,
    );
    const css = { x: anchor.x + 10, y: anchor.y - 5 };
    const projection = resolveViewport(panned, scene.bounds, ctx.size);
    expect(pickViewportElement(panned, projection, ctx, css)?.id).toBe(
      "space-right",
    );
    const isolated = updateViewport(
      panned,
      { type: "setVisibleKeys", ids: ["space-left"] },
      ctx,
    );
    expect(pickViewportElement(isolated, projection, ctx, css)?.id).toBe(
      "space-left",
    );
    expect(
      pickViewportElement(isolated, projection, ctx, {
        ...css,
        x: css.x + 1e-10,
      }),
    ).toBeNull();
    expect(
      pickViewportElement(panned, projection, ctx, { ...css, x: css.x - 1e-10 })
        ?.id,
    ).toBe("space-left");
  },
);

test("projection keeps the representable S04 slit outside its own outline", () => {
  const slit = Number.EPSILON / 4;
  const { elements } = resolveGeometry([
    {
      id: "slit",
      kind: "key",
      pose: { x: 0, y: 0 },
      shape: {
        type: "rect-union",
        rects: [
          { x: -1, y: 0, w: 2, h: 1 },
          { x: -1, y: 1, w: 1, h: 1 },
          { x: slit, y: 1, w: 1, h: 1 },
        ],
      },
    },
  ]);
  const ctx = {
    elements,
    bounds: { minX: 0, minY: 1, maxX: 1, maxY: 2 },
    size: { width: 100, height: 100 },
  };
  const view = createViewport();
  const projection = resolveViewport(view, ctx.bounds, ctx.size)!;
  expect(
    pickViewportElement(view, projection, ctx, { x: 50 * slit, y: 50 }),
  ).toBeNull();
  expect(
    pickViewportElement(view, projection, ctx, { x: 100 * slit, y: 50 })?.id,
  ).toBe("slit");
});

test("visibility uses physical area, keeping a tangent circle and concave notch out of picks", () => {
  const scene = compileScene(createState({ layout: parse(overlap) }));
  const full = createViewport();
  const covered = applyPoint(resolved(full, scene).matrix, {
    x: 1.25,
    y: 0.75,
  });
  expect(pick(full, scene, covered.x, covered.y)).toBe("knob");
  const under = updateViewport(
    full,
    { type: "setVisibleKeys", ids: ["key"] },
    context(scene),
  );
  expect(pick(under, scene, covered.x, covered.y)).toBe("key");
  const tangent = updateViewport(
    createViewport(),
    {
      type: "cropTo",
      bounds: { minX: 1.75, minY: 0.6, maxX: 1.95, maxY: 0.9 },
    },
    context(scene),
  );
  expect(
    visibleViewportElements(
      tangent,
      resolved(tangent, scene),
      scene.elements,
    ).map(({ id }) => id),
  ).toEqual(["key", "decal"]);
  const tangentCss = applyPoint(resolved(tangent, scene).matrix, {
    x: 1.75,
    y: 0.75,
  });
  expect(pick(tangent, scene, tangentCss.x, tangentCss.y)).toBe("key");
  const corner = updateViewport(
    tangent,
    { type: "cropTo", bounds: { minX: 1.7, minY: 1.2, maxX: 1.8, maxY: 1.3 } },
    context(scene),
  );
  expect(
    visibleViewportElements(
      corner,
      resolved(corner, scene),
      scene.elements,
    ).map(({ id }) => id),
  ).toEqual(["key", "decal"]);
  const isolated = updateViewport(
    corner,
    { type: "setVisibleKeys", ids: ["knob"] },
    context(scene),
  );
  expect(
    visibleViewportElements(
      isolated,
      resolved(isolated, scene),
      scene.elements,
    ),
  ).toEqual([]);

  const enter = compileScene(createState({ layout: parse(iso) }));
  const notch = updateViewport(
    createViewport(),
    {
      type: "cropTo",
      bounds: { minX: 0.1, minY: 1.25, maxX: 0.5, maxY: 1.75 },
    },
    context(enter),
  );
  expect(
    visibleViewportElements(notch, resolved(notch, enter), enter.elements),
  ).toEqual([]);
  const sliver = updateViewport(
    notch,
    {
      type: "cropTo",
      bounds: { minX: 0.1, minY: 1.25, maxX: 0.51, maxY: 1.75 },
    },
    context(enter),
  );
  expect(
    visibleViewportElements(
      sliver,
      resolved(sliver, enter),
      enter.elements,
    ).map(({ id }) => id),
  ).toEqual(["enter"]);
});

test("resize through zero suspends projection and preserves pan, zoom, crop and filter", () => {
  const scene = compileScene(pair());
  const ctx = context(scene);
  const initial = createViewport();
  const cropInput = { ...fixture.crop };
  const crop = updateViewport(
    initial,
    { type: "cropTo", bounds: cropInput },
    ctx,
  );
  cropInput.minX = 0;
  const filter = updateViewport(
    crop,
    { type: "setVisibleKeys", ids: fixture.isolated },
    ctx,
  );
  const zoomed = updateViewport(filter, { type: "setZoom", zoom: 2 }, ctx);
  const moved = updateViewport(zoomed, { type: "panBy", dx: 10, dy: -5 }, ctx);
  const zero = { ...ctx, size: { width: 0, height: 380 } };
  expect(resolveViewport(moved, scene.bounds, zero.size)).toBeNull();
  expect(pickViewportElement(moved, null, zero, { x: 0, y: 0 })).toBeNull();
  expect(
    pickViewportElement(moved, resolved(moved, scene), zero, { x: 0, y: 100 }),
  ).toBeNull();
  expect(visibleViewportElements(moved, null, scene.elements)).toEqual([]);
  expect(() =>
    updateViewport(
      moved,
      { type: "setZoom", zoom: 3, anchor: { x: 0, y: 0 } },
      zero,
    ),
  ).toThrow(expect.objectContaining({ code: "INVALID_VIEWPORT" }));
  expect(updateViewport(moved, { type: "setZoom", zoom: 3 }, zero).pan).toEqual(
    { x: 15, y: -7.5 },
  );
  expect(
    updateViewport(
      moved,
      { type: "fitKeys", ids: ["space-left"], padding: 0 },
      zero,
    ).frame,
  ).toEqual({ minX: -0.5, minY: 2.5, maxX: 0.5, maxY: 3.5 });
  expect(moved).toEqual({
    frame: fixture.crop,
    crop: fixture.crop,
    visibleKeys: fixture.isolated,
    zoom: 2,
    pan: { x: 10, y: -5 },
  });
  const doubled = resolveViewport(moved, scene.bounds, {
    width: 1060,
    height: 760,
  })!;
  // At double host size the scale doubles, while CSS pan remains (10,-5).
  numbers(doubled.matrix, [1060, 0, 0, 1060, 10, -2805]);
  const reset = updateViewport(moved, { type: "resetViewport" }, ctx);
  expect(reset).toEqual(initial);
  numbers(resolved(reset, scene).matrix, fixture.fit);
});

test("invalid viewport actions reject atomically and an off-host crop stays hidden", () => {
  const scene = compileScene(pair());
  const ctx = context(scene);
  const active = updateViewport(
    createViewport(),
    { type: "setVisibleKeys", ids: ["space-left"] },
    ctx,
  );
  const before = structuredClone(active);
  const failures: ViewportAction[] = [
    { type: "setZoom", zoom: 0 },
    { type: "setZoom", zoom: Number.MIN_VALUE },
    { type: "setZoom", zoom: 1, anchor: { x: Infinity, y: 0 } },
    { type: "panBy", dx: Infinity, dy: 0 },
    { type: "setVisibleKeys", ids: ["space"] },
    { type: "setVisibleKeys", ids: ["missing"] },
    { type: "fitKeys", ids: ["space-right"] },
    { type: "fitKeys", ids: [] },
    { type: "fitKeys", ids: ["space-left"], padding: -0.1 },
    { type: "cropTo", bounds: { minX: 2, minY: 0, maxX: 1, maxY: 1 } },
  ];
  for (const action of failures) {
    expect(() => updateViewport(active, action, ctx)).toThrow(
      expect.objectContaining({ code: "INVALID_VIEWPORT" }),
    );
    expect(active).toEqual(before);
  }
  const decorated = compileScene(createState({ layout: parse(overlap) }));
  expect(() =>
    updateViewport(
      createViewport(),
      { type: "setVisibleKeys", ids: ["decal"] },
      context(decorated),
    ),
  ).toThrow(expect.objectContaining({ code: "INVALID_VIEWPORT" }));
  const cropped = updateViewport(
    active,
    { type: "cropTo", bounds: fixture.crop },
    ctx,
  );
  const offscreen = updateViewport(
    cropped,
    { type: "panBy", dx: 2000, dy: 0 },
    ctx,
  );
  expect(resolved(offscreen, scene).clip).toBeNull();
  expect(pick(offscreen, scene, 250, 150)).toBeNull();
  expect(
    updateViewport(cropped, { type: "cropTo", bounds: null }, ctx),
  ).toEqual(active);
});

test("variant changes permanently prune the filter and named layouts reset the viewport", () => {
  const current = pair();
  const split = compileScene(current);
  const view = updateViewport(
    createViewport(),
    { type: "fitKeys", ids: ["space-left"] },
    context(split),
  );
  const isolated = updateViewport(
    view,
    { type: "setVisibleKeys", ids: ["space-left"] },
    context(split),
  );
  const layer = compileScene(
    reduceState(current, { type: "setLayer", layer: "nav" }),
  );
  expect(reconcileViewport(isolated, split.layout, layer)).toBe(isolated);
  const one = compileScene(
    reduceState(current, {
      type: "setChoice",
      option: "spacebar",
      choice: "one",
    }),
  );
  const pruned = reconcileViewport(isolated, split.layout, one);
  expect(pruned).toEqual({ ...isolated, visibleKeys: [] });
  expect(reconcileViewport(pruned, one.layout, split)).toBe(pruned);
  const named = compileScene(createState({ layout: parse(empty) }));
  expect(reconcileViewport(pruned, one.layout, named)).toEqual(
    createViewport(),
  );
});
