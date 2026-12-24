import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { parseNative, parseKeymap } from "keyviz/adapters";
import { parseCompact } from "keyviz/adapters/compact";
import { createState, reduceState, resolveView } from "keyviz/core";

const text = (path) =>
  readFileSync(new URL("../../" + path, import.meta.url), "utf8");
const layoutText = text("expo/pages/keymaps/split-space/layout.json");
const mapText = text("expo/pages/keymaps/split-space/keymap.json");
assert.equal(layoutText, text("docs/examples/layout.json"));
assert.equal(mapText, text("docs/examples/keymap.json"));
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
