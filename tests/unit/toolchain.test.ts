import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import lockfile from "../../package-lock.json" with { type: "json" };
import manifest from "../../package.json" with { type: "json" };

const minimumNodeMajor = 24;
const minimumNpmMajor = 11;
const exactVersion = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

test("the package engines specify open minimum versions for Node and npm", () => {
  expect(manifest.engines).toEqual({
    node: `>=${minimumNodeMajor}.0.0`,
    npm: `>=${minimumNpmMajor}.0.0`,
  });
});

test("the lockfile root matches the package engine policy", () => {
  expect(lockfile.packages[""].engines).toEqual(manifest.engines);
});

test("fnm and CI select an exact Node version that meets the minimum", () => {
  const file = new URL("../../.node-version", import.meta.url);
  const version = readFileSync(file, "utf8").trim();

  expect(version).toMatch(exactVersion);
  expect(Number.parseInt(version, 10)).toBeGreaterThanOrEqual(minimumNodeMajor);
});

test("the npm install spec pins an exact npm version that meets the minimum", () => {
  expect(manifest.packageManager).toMatch(/^npm@/);
  const version = manifest.packageManager.slice("npm@".length);

  expect(version).toMatch(exactVersion);
  expect(Number.parseInt(version, 10)).toBeGreaterThanOrEqual(minimumNpmMajor);
});
