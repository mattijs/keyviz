import assert from "node:assert/strict";
import { SvgRenderer } from "keyviz/renderers/svg";
import { KeyvizError } from "keyviz/core";

assert.equal(typeof document, "undefined");
const renderer = new SvgRenderer();
assert.deepEqual(renderer.capabilities, {
  interactive: true,
  svgExport: false,
  rasterExport: false,
  htmlExport: false,
});
const invalid = { name: KeyvizError.name, code: "INVALID_LIFECYCLE" };
assert.throws(() => renderer.update({}), invalid);
assert.throws(() => renderer.mount(null, {}), invalid);
renderer.dispose();
renderer.dispose();
