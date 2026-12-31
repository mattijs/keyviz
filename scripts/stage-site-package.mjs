import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import process from "node:process";
import { stageBrowserPackage } from "./stage-browser-package.mjs";

const [output] = process.argv.slice(2);
if (!output) throw new Error("Supply the temporary catalog output directory.");
const files = new Map();
await stageBrowserPackage(files, ["adapters", "core", "viewer", "svg", "html"]);
for (const [name, contents] of files) {
  const path = join(output, name);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, contents);
}
