import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import Ajv from "ajv";
import standalone from "ajv/dist/standalone/index.js";
import { bundle, withBrowser, work } from "./common.mjs";

const directory = join(work, "s03");
mkdirSync(directory, { recursive: true });
const save = (name, text) => writeFileSync(join(directory, name), text);
const saveJson = (name, value) => save(name, JSON.stringify(value, null, 2) + "\n");
const strictObject = (properties) => ({
  type: "object", properties, required: Object.keys(properties), additionalProperties: false,
});
const list = (items) => ({ type: "array", items });
const id = { type: "string", minLength: 1 };
const positive = { type: "number", exclusiveMinimum: 0 };
const kinds = { rect: { w: positive, h: positive }, circle: { radius: positive } };

// Conditional branches keep the shape path specific using standard JSON Schema keywords.
const shape = {
  type: "object",
  properties: { type: { enum: Object.keys(kinds) } }, required: ["type"],
  allOf: Object.entries(kinds).map(([type, fields]) => ({
    if: { properties: { type: { const: type } } },
    then: strictObject({ type: { const: type }, ...fields }),
  })),
};
const authored = {
  $schema: "http://json-schema.org/draft-07/schema#",
  ...strictObject({ layouts: list(strictObject({ id, elements: list(strictObject({ id, shape })) })) }),
};
saveJson("ajv.schema.json", authored);
// Ajv's ESM output still imports the minLength helper with require().
const ajv = new Ajv({ strict: true, code: { source: true } });
save("standalone.cjs", standalone(ajv, ajv.compile(authored)));

save("shared.mjs", `
export const pointer = (parts) => parts.map(token => "/" + String(token).replaceAll("~", "~0").replaceAll("/", "~1")).join("");
export function fault(path, unknown = false) {
  return { code: !unknown && /\\/shape(?:\\/|$)/.test(path) ? "INVALID_SHAPE" : "INVALID_INPUT", path };
}
export function semantics({ layouts }) {
  for (const [li, { elements }] of layouts.entries()) {
    const seen = new Set();
    for (const [ei, { id }] of elements.entries()) {
      if (seen.has(id)) return { code: "DUPLICATE_ID", path: pointer(["layouts", li, "elements", ei, "id"]) };
      seen.add(id);
    }
  }
  return null;
}
`);
const source = {
  ajv: `
    import check from "./standalone.cjs";
    import { fault, pointer, semantics } from "./shared.mjs";
    export default input => {
      if (check(input)) return semantics(input);
      const { instancePath, keyword, params } = check.errors[0];
      const key = params.additionalProperty ?? params.missingProperty;
      return fault(instancePath + (key === undefined ? "" : pointer([key])), keyword === "additionalProperties");
    };
  `,
  zod: `
    import { array, config, discriminatedUnion, literal, number, strictObject, string } from "zod/v4";
    import { fault, pointer, semantics } from "./shared.mjs";
    config({ jitless: true });
    const id = string().min(1);
    const positive = number().positive();
    const shape = discriminatedUnion("type", [
      strictObject({ type: literal("rect"), w: positive, h: positive }),
      strictObject({ type: literal("circle"), radius: positive }),
    ]);
    export const schema = strictObject({ layouts: array(strictObject({ id, elements: array(strictObject({ id, shape })) })) });
    export default input => {
      const result = schema.safeParse(input);
      if (result.success) return semantics(result.data);
      const { code, path, keys } = result.error.issues[0];
      return fault(pointer(keys ? [...path, keys[0]] : path), code === "unrecognized_keys");
    };
  `,
  hand: `
    import { fault, pointer, semantics } from "./shared.mjs";
    function record(value, path, keys) {
      if (!value || typeof value !== "object" || Array.isArray(value)) return fault(path);
      const extra = Object.keys(value).sort().find(key => !keys.includes(key));
      if (extra !== undefined) return fault(path + pointer([extra]), true);
      const missing = keys.find(key => !Object.hasOwn(value, key));
      return missing === undefined ? null : fault(path + pointer([missing]));
    }
    function entry(value, path, key) {
      return record(value, path, ["id", key]) ||
        (typeof value.id !== "string" || !value.id ? fault(path + "/id") : null);
    }
    export default input => {
      const root = record(input, "", ["layouts"]);
      if (root) return root;
      if (!Array.isArray(input.layouts)) return fault("/layouts");
      for (const [li, layout] of input.layouts.entries()) {
        const path = "/layouts/" + li;
        const invalidLayout = entry(layout, path, "elements");
        if (invalidLayout) return invalidLayout;
        if (!Array.isArray(layout.elements)) return fault(path + "/elements");
        for (const [ei, element] of layout.elements.entries()) {
          const base = path + "/elements/" + ei;
          const invalidElement = entry(element, base, "shape");
          if (invalidElement) return invalidElement;
          const shape = element.shape;
          const pathToShape = base + "/shape";
          const dimensions = shape?.type === "rect" ? ["w", "h"] : ["radius"];
          if (shape?.type !== "rect" && shape?.type !== "circle") {
            return fault(shape && typeof shape === "object" && !Array.isArray(shape) ? pathToShape + "/type" : pathToShape);
          }
          const invalidShape = record(shape, pathToShape, ["type", ...dimensions]);
          if (invalidShape) return invalidShape;
          for (const key of dimensions) {
            if (!Number.isFinite(shape[key]) || shape[key] <= 0) return fault(pathToShape + "/" + key);
          }
        }
      }
      return semantics(input);
    };
  `,
};

const example = JSON.parse(readFileSync("docs/examples/layout.json", "utf8"));
const [{ id: layoutId, elements }] = example.layouts;
const { id: rectId, shape: rect } = elements[0];
const { id: circleId, shape: { type, radius } } = elements.find(item => item.kind === "encoder");
const valid = { layouts: [{ id: layoutId, elements: [{ id: rectId, shape: rect }, { id: circleId, shape: { type, radius } }] }] };
const mutate = (name, element, change, code, tail) => {
  const input = structuredClone(valid);
  change(input.layouts[0].elements[element]);
  return { name, input, expected: { code, path: `/layouts/0/elements/${element}${tail}` } };
};
const cases = [
  { name: "valid", input: valid, expected: null },
  mutate("unknown escaped key", 1, e => { e.shape["extra~/axis"] = 1; }, "INVALID_INPUT", "/shape/extra~0~1axis"),
  mutate("unknown discriminant", 1, e => { e.shape.type = "triangle"; }, "INVALID_SHAPE", "/shape/type"),
  mutate("nonfinite", 1, e => { e.shape.radius = Infinity; }, "INVALID_SHAPE", "/shape/radius"),
  mutate("zero width", 0, e => { e.shape.w = 0; }, "INVALID_SHAPE", "/shape/w"),
  mutate("missing width", 0, e => { delete e.shape.w; }, "INVALID_SHAPE", "/shape/w"),
  mutate("empty id", 1, e => { e.id = ""; }, "INVALID_INPUT", "/id"),
  mutate("duplicate id", 1, e => { e.id = rectId; }, "DUPLICATE_ID", "/id"),
];

for (const [name, content] of Object.entries(source)) save(`${name}.mjs`, content);
const { schema } = await import("./s03/zod.mjs");
const { toJSONSchema } = await import("zod/v4");
const generated = toJSONSchema(schema, { target: "draft-07" });
saveJson("zod.schema.json", generated);
const checkGenerated = ajv.compile(generated);
for (const { name, input, expected } of cases) {
  assert.equal(checkGenerated(input), !expected || expected.code === "DUPLICATE_ID", name);
}
console.log("Zod-generated draft-07 schema reproduces every structural outcome in Ajv");
console.log("JSON Schema artifacts: Ajv authored, Zod generated, hand parser has no generator");

await withBrowser(async (page) => {
  await page.setContent(`<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src blob:">`);
  const control = await page.evaluate(async () => {
    const url = URL.createObjectURL(new Blob(['export default new Function("return 1")()'], { type: "text/javascript" }));
    try { await import(url); return "allowed"; }
    catch (error) { return error.name; }
    finally { URL.revokeObjectURL(url); }
  });
  assert.equal(control, "EvalError", "CSP control must block runtime code generation");
  for (const name of Object.keys(source)) {
    const { default: validate } = await import(`./s03/${name}.mjs`);
    const multi = structuredClone(valid);
    Object.assign(multi.layouts[0].elements[0].shape, { z: 1, a: 2 });
    console.log(name, "two unknown fields in z,a insertion order", validate(multi));
    for (const { input, expected, name: test } of cases) assert.deepEqual(validate(input), expected, `${name}: ${test}`);
    const { code, bytes, gzip } = await bundle(`export { default } from "./s03/${name}.mjs";`);
    const result = await page.evaluate(async ({ code, inputs }) => {
      const url = URL.createObjectURL(new Blob([code], { type: "text/javascript" }));
      const violations = [];
      const record = (event) => violations.push(event.blockedURI);
      window.addEventListener("securitypolicyviolation", record);
      try {
        const { default: validate } = await import(url);
        const diagnostics = inputs.map(validate);
        await new Promise(resolve => setTimeout(resolve, 0));
        return { diagnostics, violations };
      } finally {
        window.removeEventListener("securitypolicyviolation", record);
        URL.revokeObjectURL(url);
      }
    }, { code, inputs: cases.map(({ input }) => input) });
    assert.deepEqual(result.diagnostics, cases.map(({ expected }) => expected), name);
    assert.deepEqual(result.violations, [], name);
    console.log(name, { bytes, gzip, csp: "passed", diagnostics: result.diagnostics });
  }
});
