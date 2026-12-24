import { globSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { validateLayout } from "../../src/model/validate-layout.js";

const sources = [
  "docs/examples/layout.json",
  ...globSync("tests/fixtures/synthetic/*/*.native.json"),
  ...globSync("tests/fixtures/keyboards/*/native-*.json").filter(
    (file) => !file.includes("keymap"),
  ),
];

test.each(sources)("preserves the native layout from %s", (source) => {
  const text = readFileSync(source, "utf8");
  const parsed = JSON.parse(text);
  const loaded = validateLayout(text);
  expect(loaded.diagnostics).toEqual([]);
  expect(loaded.ok && loaded.value).toEqual(parsed);
  if (!loaded.ok) throw new Error("Missing layout");
  expect(validateLayout(JSON.stringify(loaded.value))).toEqual(loaded);
});
