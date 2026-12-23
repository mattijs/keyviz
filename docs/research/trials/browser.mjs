import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { work, bundle, fork, withBrowser } from "./common.mjs";

const rows = JSON.parse(readFileSync("tests/fixtures/synthetic/f01/macropad.kle.json"));
const expected = JSON.parse(readFileSync("tests/fixtures/synthetic/expectations.json")).f01;
const base = await bundle("export const parse = rows => rows");
const declarations = [];
await withBrowser(async page => {
  for (const specifier of ["@ijprest/kle-serial", fork]) {
    const source = `import { Serial } from "${specifier}";
      export const parse = (rows: unknown[]) => Serial.deserialize(rows).keys;`;
    const entry = await bundle(source);
    const keys = await page.evaluate(async ({code, rows}) => {
      const url = URL.createObjectURL(new Blob([code], {type:"text/javascript"}));
      try {
        return (await import(url)).parse(rows).map(k => [k.x,k.y,k.labels[0]]);
      } finally { URL.revokeObjectURL(url); }
    }, {code: entry.code, rows});
    assert.deepEqual(keys, expected.worldOrigins.map((p,i) => [...p,expected.defaultLegends.kle[i]]));
    console.log(specifier, { raw: entry.bytes, gzip: entry.gzip, baseline: base.gzip, delta: entry.gzip-base.gzip });
    declarations.push(source);
  }
});
for (const source of declarations) {
  writeFileSync(join(work,"import.mts"),source);
  execFileSync(join(work,"node_modules/.bin/tsc"),["--strict","--noEmit","--module","NodeNext","--target","ES2022","import.mts"],{cwd:work,stdio:"inherit"});
}
console.log("Both strict TypeScript imports passed");
