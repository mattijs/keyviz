import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { parseNative, parseKeymap } from "keyviz/adapters";
import { parseCompact } from "keyviz/adapters/compact";
import {
  compileScene,
  createState,
  findKeysByBinding,
  reduceState,
  resolveView,
} from "keyviz/core";
import {
  applyPoint,
  createViewport,
  invert,
  pickViewportElement,
  poseMatrix,
  resolveViewport,
} from "keyviz/geometry";

const text = (path) =>
  readFileSync(new URL("../../" + path, import.meta.url), "utf8");
const layoutText = text("expo/pages/keymaps/split-space/layout.json");
const mapText = text("expo/pages/keymaps/split-space/keymap.json");
assert.equal(layoutText, text("docs/examples/layout.json"));
assert.equal(mapText, text("docs/examples/keymap.json"));
assert.equal(
  layoutText,
  text("expo/pages/layouts/scene-inspector/layout.json"),
);
assert.equal(mapText, text("expo/pages/layouts/scene-inspector/keymap.json"));
assert.equal(layoutText, text("expo/pages/renderers/keyboard/layout.json"));
assert.equal(mapText, text("expo/pages/renderers/keyboard/keymap.json"));
assert.equal(
  layoutText,
  text("expo/pages/keymaps/layer-switching/layout.json"),
);
assert.equal(mapText, text("expo/pages/keymaps/layer-switching/keymap.json"));
const native = parseNative(layoutText);
assert(native.ok);
const map = parseKeymap(mapText, native.value);
assert(map.ok);
const initial = createState({ layout: native.value, keymap: map.value });
const split = reduceState(initial, {
  type: "setChoice",
  option: "spacebar",
  choice: "split",
});
assert.equal(resolveView(initial).elements.length, 4);
assert.equal(resolveView(split).elements.length, 5);
const scene = compileScene(split);
assert.deepEqual(findKeysByBinding(scene, { tap: "Backspace" }), [
  "space-right",
]);
const viewport = createViewport();
const size = { width: 530, height: 380 };
const projection = resolveViewport(viewport, scene.bounds, size);
assert.equal(
  pickViewportElement(
    viewport,
    projection,
    { size, elements: scene.elements },
    { x: 115, y: 315 },
  )?.id,
  "space-right",
);
const transform = poseMatrix({ x: 2, y: 1, angle: 90, pivot: { x: 1, y: 1 } });
const point = applyPoint(transform, { x: 1, y: 0 });
assert.deepEqual(point, { x: 1, y: 3 });
assert(Math.abs(applyPoint(invert(transform), point).x - 1) < 1e-8);
const compact = parseCompact(text("expo/pages/layouts/compact/compact.json"));
assert(compact.ok);
assert.deepEqual(
  compact.value,
  JSON.parse(text("tests/fixtures/compact.native.json")),
);
assert.deepEqual(parseNative(JSON.stringify(compact.value)), compact);
assert.equal(parseNative("[]").ok, false);
await assert.rejects(import("keyviz/adapters/kle"), {
  code: "ERR_PACKAGE_PATH_NOT_EXPORTED",
});
