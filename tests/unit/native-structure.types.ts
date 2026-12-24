import type {
  Address,
  KeymapDocument,
  LayoutDocument,
  Shape,
} from "../../src/model/types.js";

export const shapes = [
  { type: "rect", w: 1, h: 2 },
  { type: "circle", radius: 0.5, center: { x: 0.5, y: 0.5 } },
  { type: "rect-union", rects: [{ x: 0, y: 0, w: 1, h: 1 }] },
  {
    type: "polygon",
    points: [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 0, y: 1 },
    ],
  },
] satisfies Shape[];

export const layout = {
  schemaVersion: 1,
  id: "model",
  name: "Native v1",
  units: "u",
  defaultLayout: "main",
  layouts: [
    {
      id: "main",
      elements: shapes.map((shape, index) => ({
        id: String(index),
        kind: "key" as const,
        pose: { x: index - 1, y: 0 },
        shape,
        address: { kind: "position" as const, index, layout: "main" },
      })),
    },
  ],
} satisfies LayoutDocument;

export const keymap = {
  schemaVersion: 1,
  layoutId: "model",
  layers: [
    {
      id: "0",
      name: "Base",
      bindings: [
        { target: { kind: "element", layout: "main", id: "0" }, tap: "A" },
        { target: { kind: "matrix", row: 0, col: 0 }, hold: "Ctrl" },
        { target: { kind: "position", index: 1, layout: "main" }, legends: [] },
        { target: { kind: "encoder", index: 0 }, turn: { cw: "Vol+" } },
      ],
    },
  ],
} satisfies KeymapDocument;

export function shapeDimension(shape: Shape) {
  switch (shape.type) {
    case "rect":
      return shape.w;
    case "circle":
      return shape.radius;
    case "rect-union":
      return shape.rects.length;
    case "polygon":
      return shape.points.length;
    default:
      return shape satisfies never;
  }
}

// @ts-expect-error LayoutDocument uses the numeric version literal 1.
({ ...layout, schemaVersion: 2 }) satisfies LayoutDocument;
// @ts-expect-error LayoutDocument has fixed units.
({ ...layout, units: "mm" }) satisfies LayoutDocument;
// @ts-expect-error KeymapDocument has its own version and root fields.
({ ...keymap, schemaVersion: "1" }) satisfies KeymapDocument;
// @ts-expect-error Native document object literals cannot add arbitrary fields.
({ ...keymap, layouts: [] }) satisfies KeymapDocument;
// @ts-expect-error A rect requires both dimensions.
({ type: "rect", w: 1 }) satisfies Shape;
// @ts-expect-error A circle requires a point for its center.
({ type: "circle", radius: 1 }) satisfies Shape;
// @ts-expect-error A union contains rectangles, not points.
({ type: "rect-union", rects: [{ x: 0, y: 0 }] }) satisfies Shape;
// @ts-expect-error A polygon cannot include fields from other shapes.
({ type: "polygon", points: [], radius: 2 }) satisfies Shape;
// @ts-expect-error A position requires a scoped layout ID.
({ kind: "position", index: 0 }) satisfies Address;
