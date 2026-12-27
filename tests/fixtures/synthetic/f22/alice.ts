import type { Element, KeymapDocument } from "../../../../src/model/types.js";
import { elementTarget, keyRow, nativeLayout, rectKey } from "../builders.js";

/** F22 pairs two splayed alpha groups with independent B bindings and static outer columns. */
export function alice() {
  const left = [
    ...keyRow(2.25, 0.5, [..."QWER"]),
    ...keyRow(2.25, 1.5, [..."ASDF"]),
    ...keyRow(2.25, 2.5, [..."ZXC", ["b-left", "B"]]),
  ];
  const right = [
    ...keyRow(7.75, 0.5, [..."YUIO"]),
    ...keyRow(7.75, 1.5, [..."HJKL"]),
    ...keyRow(7.75, 2.5, [["b-right", "B"], ..."NMP"]),
  ];
  function splay(
    keys: Element[],
    side: "left" | "right",
    pivotX: number,
    angle: number,
  ): Element[] {
    return keys.map((key) => ({
      ...key,
      group: side,
      pose: { ...key.pose, angle, pivot: { x: pivotX, y: 0.5 } },
    }));
  }
  const layout = nativeLayout("fixture-alice", "Synthetic Alice-style", [
    rectKey("left-outer-1", "Esc", 0, 0),
    rectKey("left-outer-2", "Tab", 0, 1),
    rectKey("left-outer-3", "Shift", 0, 2),
    ...splay(left, "left", 5.25, 30),
    ...splay(right, "right", 8.75, -30),
    rectKey("right-outer-1", "Backspace", 13, 0),
    rectKey("right-outer-2", "Enter", 13, 1),
    rectKey("right-outer-3", "Shift", 13, 2),
    rectKey("space-left", "Space", 2.5, 4, 2),
    rectKey("space-right", "Space", 9.5, 4, 2),
  ]);
  const keymap: KeymapDocument = {
    schemaVersion: 1,
    layoutId: layout.id,
    layers: [
      {
        id: "base",
        name: "Base",
        bindings: [
          { target: elementTarget("b-left"), tap: "B" },
          { target: elementTarget("b-right"), tap: "B" },
        ],
      },
      {
        id: "alternate",
        name: "Alternate",
        bindings: [
          { target: elementTarget("b-left"), tap: "B" },
          { target: elementTarget("b-right"), disabled: true },
        ],
      },
    ],
  };
  return { layout, keymap };
}
