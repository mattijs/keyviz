import type { KeymapDocument } from "../../../../src/model/types.js";
import { keyRow, matrix, nativeLayout } from "../builders.js";

/** F24 isolates JIS-style bottom-row geometry and literal conversion legends. */
export function jis() {
  const rows = [
    keyRow(0, 0, [
      ["esc", "Esc"],
      ["jis-q", "た"],
      ["jis-w", "て"],
      ["jis-e", "い"],
    ]),
    keyRow(0.25, 1, [
      ["tab", "Tab", 1.5],
      ["jis-a", "ち"],
      ["jis-s", "と"],
      ["jis-d", "し"],
    ]),
    keyRow(0, 2, [
      ["ctrl", "Ctrl"],
      ["muhenkan", "無変換", 1.25],
      ["space", "Space", 2.5],
      ["henkan", "変換", 1.25],
      ["kana", "かな"],
      ["alt", "Alt"],
    ]),
  ];
  const elements = rows.flatMap((keys, row) =>
    keys.map((key, col) => ({ ...key, address: matrix(row, col) })),
  );
  const layout = nativeLayout("fixture-jis", "Synthetic JIS-style", elements);
  const keymap: KeymapDocument = {
    schemaVersion: 1,
    layoutId: layout.id,
    layers: [
      {
        id: "base",
        name: "Base",
        bindings: [
          {
            target: matrix(2, 1),
            tap: "NonConvert",
            legends: [{ text: "無変換", anchor: "center" }],
          },
          {
            target: matrix(2, 3),
            tap: "Convert",
            legends: [{ text: "変換", anchor: "center" }],
          },
          {
            target: matrix(2, 4),
            tap: "KanaMode",
            legends: [{ text: "かな", anchor: "center" }],
          },
        ],
      },
    ],
  };
  return { layout, keymap };
}
