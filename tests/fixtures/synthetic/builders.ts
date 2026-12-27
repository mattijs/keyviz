import type {
  Element,
  ElementTarget,
  LayoutDocument,
  MatrixAddress,
} from "../../../src/model/types.js";

export function rectKey(
  id: string,
  label: string,
  x: number,
  y: number,
  w = 1,
  h = 1,
): Element {
  return {
    id,
    kind: "key",
    pose: { x, y },
    shape: { type: "rect", w, h },
    legends: [{ text: label, anchor: "center" }],
  };
}

type RowKey = string | readonly [id: string, label: string, width?: number];

export function keyRow(
  startX: number,
  y: number,
  row: readonly RowKey[],
): Element[] {
  let x = startX;
  return row.map((entry) => {
    const [id, label, width = 1] =
      typeof entry === "string" ? [entry.toLowerCase(), entry] : entry;
    const key = rectKey(id, label, x, y, width);
    x += width;
    return key;
  });
}

export function nativeLayout(
  id: string,
  name: string,
  elements: Element[],
): LayoutDocument {
  return {
    schemaVersion: 1,
    id,
    name,
    units: "u",
    defaultLayout: "main",
    layouts: [{ id: "main", elements }],
  };
}

export function matrix(row: number, col: number): MatrixAddress {
  return { kind: "matrix", row, col };
}

export function elementTarget(id: string): ElementTarget {
  return { kind: "element", layout: "main", id };
}
