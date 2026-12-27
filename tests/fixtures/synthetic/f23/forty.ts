import type { KeymapDocument } from "../../../../src/model/types.js";
import { elementTarget, keyRow, nativeLayout, rectKey } from "../builders.js";

/** F23 maps digits onto the first row without adding a number row. */
export function forty() {
  const top = keyRow(0, 0, [..."QWERTYUIOP"]);
  const layout = nativeLayout("fixture-forty", "Synthetic 40%", [
    ...top,
    ...keyRow(0.25, 1, [..."ASDFGHJKL"]),
    ...keyRow(0.75, 2, [..."ZXCVBNM", ["comma", ","]]),
    rectKey("ctrl", "Ctrl", 1.5, 3),
    rectKey("space-left", "Space", 2.5, 3, 2),
    rectKey("space-right", "Space", 5, 3, 2),
    rectKey("fn", "Fn", 7, 3),
  ]);
  const keymap: KeymapDocument = {
    schemaVersion: 1,
    layoutId: layout.id,
    layers: [
      { id: "base", name: "Base", bindings: [] },
      {
        id: "digits",
        name: "Digits",
        bindings: top.map(({ id }, index) => ({
          target: elementTarget(id),
          tap: String((index + 1) % 10),
        })),
      },
    ],
  };
  return { layout, keymap };
}
