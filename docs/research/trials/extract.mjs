import { readFileSync } from "node:fs";
import { join } from "node:path";
import { bundle, fork, kleNg, tools, withBrowser, work } from "./common.mjs";
import { createRequire } from "node:module";

const { Key, KeyboardMetadata, Serial } = createRequire(import.meta.url)(fork);
const fixture = file => JSON.parse(readFileSync("tests/fixtures/synthetic/" + file));
const key = file => Serial.deserialize(fixture(file)).keys[0];
const knob = Object.assign(new Key(), { x: 3.5, sm: "rot_ec11" });
knob.labels[4] = "Vol";
const keys = [key("f06/split.kle.json"), key("f03/iso.kle.json"), knob];
keys[0].labels[0] = "<b>&</b>";
const unit = 80;
const meta = new KeyboardMetadata();

// Each entry bundles the public class or helper in isolation, excluding the adapter.
const entries = [
  ["html", kleNg + "/layout-export/HtmlLayoutRenderer.ts", "htmlLayoutRenderer"],
  ["svg", kleNg + "/layout-export/SvgLayoutRenderer.ts", "svgLayoutRenderer"],
  ["canvas", kleNg + "/canvas-renderer.ts", "CanvasRenderer"],
  ["tools", tools + "/geometry.js", "transformKeyPolygon"],
];
const modules = {};
for (const [name, path, symbol] of entries) {
  const { code, inputs, gzip } = await bundle(`export { ${symbol} as trial } from "${path}"`);
  const lines = readFileSync(join(work, path), "utf8").trimEnd().split("\n").length;
  console.log(name, { lines, sources: inputs.length - 1, gzip });
  modules[name] = code;
}
modules.normalize = (await bundle(
  `export { normalizeLayoutInput as trial } from "${kleNg}/layout-export/layout-render-utils.ts"`
)).code;

await withBrowser(async page => {
  const results = await page.evaluate(async ({ modules, keys, unit, meta }) => {
    const load = async name => {
      const url = URL.createObjectURL(new Blob([modules[name]], { type: "text/javascript" }));
      try { return (await import(url)).trial; } finally { URL.revokeObjectURL(url); }
    };
    const scene = (await load("normalize"))(keys, meta, "Scene", unit);
    const report = {};
    for (const name of ["html", "svg"]) {
      const source = (await load(name)).render(scene);
      const doc = new DOMParser().parseFromString(source, name === "html" ? "text/html" : "image/svg+xml");
      if (doc.querySelector("parsererror")) throw Error("Invalid " + name);
      report[name] = {
        literal: doc.documentElement.textContent.includes("<b>&</b>"),
        buttons: doc.querySelectorAll('button,[role="button"]').length,
        pathCount: doc.querySelectorAll("path").length,
        circles: doc.querySelectorAll("circle").length,
      };
    }
    const canvas = document.createElement("canvas");
    canvas.width = 700;
    canvas.height = 400;
    const Renderer = await load("canvas");
    const renderer = new Renderer(canvas, { unit, background: "#ffffff" });
    renderer.getContext().translate(280, 140);
    renderer.render(keys, [], meta);
    const pick = (x,y) => keys.indexOf(renderer.getKeyAtPosition(x*unit,y*unit,keys));
    report.canvas = {
      bounds: renderer.calculateBounds(keys),
      picks: [[-2.75,-1], [0.25,0.5], [0.25,1.5], [4,0.5], [3.51,0.01]].map(p => pick(...p)),
    };
    return report;
  }, { modules, keys, unit, meta });
  console.log(JSON.stringify(results));
});
