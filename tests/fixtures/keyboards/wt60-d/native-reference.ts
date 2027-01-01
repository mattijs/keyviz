import type { Element } from "../../../../src/model/types.js";
import {
  keyRow,
  matrix,
  nativeLayout,
  rectKey,
} from "../../synthetic/builders.js";

// Hand-described physical rows in u, following the arrangements in the fixture
// guide and local WT60-D references. No source JSON or adapter is read here.
export function wt60NativeReference(variant: "ansi" | "iso") {
  const iso = variant === "iso";
  const isoEnter: Element = {
    ...rectKey("enter", "Enter", 13.75, 1),
    shape: {
      type: "rect-union",
      rects: [
        { x: 0, y: 0, w: 1.25, h: 2 },
        { x: -0.25, y: 0, w: 1.5, h: 1 },
      ],
    },
  };
  const rows = [
    keyRow(0, 0, [
      ["grave", "`"],
      ..."1234567890",
      ["minus", "-"],
      ["equal", "="],
      ["backspace", "Backspace", 2],
    ]),
    [
      ...keyRow(0, 1, [
        ["tab", "Tab", 1.5],
        ..."QWERTYUIOP",
        ["left-bracket", "["],
        ["right-bracket", "]"],
      ]),
      iso ? isoEnter : rectKey("backslash", "\\", 13.5, 1, 1.5),
    ],
    keyRow(0, 2, [
      ["caps-lock", "Caps Lock", 1.75],
      ..."ASDFGHJKL",
      ["semicolon", ";"],
      ["apostrophe", "'"],
      iso ? ["hash", "#"] : ["enter", "Enter", 2.25],
    ]),
    keyRow(0, 3, [
      ["left-shift", "Shift", iso ? 1.25 : 2.25],
      ...(iso ? [["backslash", "\\"] as const] : []),
      ..."ZXCVBNM",
      ["comma", ","],
      ["period", "."],
      ["slash", "/"],
      ["right-shift", "Shift", 2.75],
    ]),
    keyRow(0, 4, [
      ["left-ctrl", "Ctrl", 1.25],
      ["left-gui", "GUI", 1.25],
      ["left-alt", "Alt", 1.25],
      ["space", "Space", 6.25],
      ["right-alt", "Alt", 1.25],
      ["right-gui", "GUI", 1.25],
      ["menu", "Menu", 1.25],
      ["right-ctrl", "Ctrl", 1.25],
    ]),
  ];
  // The pinned WT60-D electrical correspondence, in native physical row order.
  const columns = [
    [0, 3, 2, 1, 4, 5, 6, 7, 8, 9, 12, 11, 10, 13],
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13],
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
    [0, ...(iso ? [1] : []), 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
    [0, 1, 2, 3, 10, 11, 12, 13],
  ];
  const elements = rows.flatMap((keys, row) =>
    keys.map((key, index) => ({
      ...key,
      address: matrix(row, columns[row]![index]!),
    })),
  );
  return nativeLayout(
    `wt60-d-native-${variant}`,
    `WT60-D native ${variant.toUpperCase()}`,
    elements,
  );
}
