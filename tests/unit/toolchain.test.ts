import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import manifest from "../../package.json" with { type: "json" };

test("fnm and CI select the exact Node version required by npm", () => {
  const file = new URL("../../.node-version", import.meta.url);
  const version = readFileSync(file, "utf8").trim();

  expect(version).toMatch(/^\d+\.\d+\.\d+$/);
  expect(version).toBe(manifest.engines.node);
});

test("the npm install spec matches the exact npm engine", () => {
  expect(manifest.engines.npm).toMatch(/^\d+\.\d+\.\d+$/);
  expect(manifest.packageManager).toBe(`npm@${manifest.engines.npm}`);
});
