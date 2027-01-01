import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { runnerImport } from "vite";
import { stageBrowserPackage } from "./stage-browser-package.mjs";

const [output] = process.argv.slice(2);
if (!output) throw new Error("Supply the temporary catalog output directory.");
const files = new Map();
await stageBrowserPackage(files, [
  "adapters",
  "core",
  "viewer",
  "svg",
  "html",
  "qmk",
]);

// Use the same independently authored P4.1 layout as Expo, not a QMK conversion.
const reference = new URL(
  "../tests/fixtures/keyboards/wt60-d/native-reference.ts",
  import.meta.url,
);
const { module } = await runnerImport(fileURLToPath(reference), {
  configFile: false,
});
files.set(
  "assets/layouts/wt60-iso.json",
  JSON.stringify(module.wt60NativeReference("iso"), null, 2) + "\n",
);
for (const [name, contents] of files) {
  const path = join(output, name);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, contents);
}
