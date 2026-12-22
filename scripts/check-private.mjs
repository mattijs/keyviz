import { strictEqual } from "node:assert/strict";
import { readFileSync } from "node:fs";
import process from "node:process";
import { URL } from "node:url";

const manifestPath =
  process.argv[2] ?? new URL("../package.json", import.meta.url);
const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));

strictEqual(
  manifest.private,
  true,
  'Keyviz package manifest must set "private": true as a JSON boolean.',
);
