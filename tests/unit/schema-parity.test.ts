import { Ajv } from "ajv";
import { expect, test } from "vitest";
import common from "../../src/model/schemas/v1/common.schema.json" with { type: "json" };
import layoutSchema from "../../src/model/schemas/v1/layout.schema.json" with { type: "json" };
import keymapSchema from "../../src/model/schemas/v1/keymap.schema.json" with { type: "json" };
import {
  validateLayoutStructure,
  validateKeymapStructure,
} from "../../src/model/structure.js";
import { layout, keymap, shapes } from "./native-structure.types.js";

test("optimized branch selection agrees with portable draft-07 schemas", () => {
  const ajv = new Ajv({ strict: true, schemas: [common] });
  const layoutCheck = ajv.compile(layoutSchema);
  const mapCheck = ajv.compile(keymapSchema);
  const key = layout.layouts[0]!.elements[0]!;
  for (const shape of [
    ...shapes,
    null,
    {},
    { type: "x" },
    { type: "rect", h: 1 },
    { type: "rect", h: 1, w: 2, points: [] },
  ]) {
    const data = {
      ...layout,
      layouts: [{ id: "main", elements: [{ ...key, shape }] }],
    };
    expect(validateLayoutStructure(data)).toBe(layoutCheck(data));
  }
  const layer = keymap.layers[0]!;
  for (const target of [
    ...layer.bindings.map((b) => b.target),
    { kind: "encoder", index: 0, layout: "a" },
    { kind: "matrix", col: 0 },
    {},
    null,
    { kind: "position", layout: "main", index: -1 },
  ]) {
    const data = {
      ...keymap,
      layers: [{ ...layer, bindings: [{ target, tap: "A" }] }],
    };
    expect(validateKeymapStructure(data)).toBe(mapCheck(data));
    const physical = {
      ...layout,
      layouts: [{ id: "main", elements: [{ ...key, address: target }] }],
    };
    expect(validateLayoutStructure(physical)).toBe(layoutCheck(physical));
  }
});
