import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";

const guard = fileURLToPath(
  new URL("../../scripts/check-private.mjs", import.meta.url),
);

test("accepts the repository manifest", () => {
  const result = spawnSync(process.execPath, [guard], { encoding: "utf8" });

  expect(result.error).toBeUndefined();
  expect(result.status, result.stderr).toBe(0);
});

test.each([
  { name: "boolean true", manifest: { private: true }, expectedStatus: 0 },
  { name: "boolean false", manifest: { private: false }, expectedStatus: 1 },
  { name: "missing", manifest: {}, expectedStatus: 1 },
  { name: "string true", manifest: { private: "true" }, expectedStatus: 1 },
])(
  "checks a manifest with private set to $name",
  ({ manifest, expectedStatus }) => {
    const directory = mkdtempSync(join(tmpdir(), "keyviz-privacy-"));

    try {
      const manifestPath = join(directory, "package.json");
      writeFileSync(manifestPath, JSON.stringify(manifest));
      const result = spawnSync(process.execPath, [guard, manifestPath], {
        encoding: "utf8",
      });

      expect(result.error).toBeUndefined();
      expect(result.status, result.stderr).toBe(expectedStatus);
      if (expectedStatus === 1) {
        expect(result.stderr).toContain(
          'Keyviz package manifest must set "private": true as a JSON boolean.',
        );
      }
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  },
);
