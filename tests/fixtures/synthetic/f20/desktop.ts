import type { Element } from "../../../../src/model/types.js";
import { keyRow, matrix, nativeLayout, rectKey } from "../builders.js";

function mainBlock(iso: boolean): Element[] {
  const isoEnter: Element = {
    ...rectKey("enter", "Enter", 13.75, 2.5),
    shape: {
      type: "rect-union",
      rects: [
        { x: 0, y: 0, w: 1.25, h: 2 },
        { x: -0.25, y: 0, w: 1.5, h: 1 },
      ],
    },
  };
  return [
    ...keyRow(0, 1.5, [
      ["grave", "`"],
      ..."1234567890",
      ["minus", "-"],
      ["equal", "="],
      ["backspace", "Backspace", 2],
    ]),
    ...keyRow(0, 2.5, [
      ["tab", "Tab", 1.5],
      ..."QWERTYUIOP",
      ["lbracket", "["],
      ["rbracket", "]"],
      ...(iso ? [] : [["backslash", "\\", 1.5] as const]),
    ]),
    ...keyRow(0, 3.5, [
      ["caps", "Caps", 1.75],
      ..."ASDFGHJKL",
      ["semicolon", ";"],
      ["apostrophe", "'"],
      iso ? ["iso-hash", "#"] : ["enter", "Enter", 2.25],
    ]),
    ...(iso ? [isoEnter] : []),
    ...keyRow(0, 4.5, [
      ["left-shift", "Shift", iso ? 1.25 : 2.25],
      ...(iso ? [["iso-backslash", "\\"] as const] : []),
      ..."ZXCVBNM",
      ["comma", ","],
      ["period", "."],
      ["slash", "/"],
      ["right-shift", "Shift", 2.75],
    ]),
    ...keyRow(0, 5.5, [
      ["left-ctrl", "Ctrl", 1.25],
      ["left-meta", "Meta", 1.25],
      ["left-alt", "Alt", 1.25],
      ["space", "Space", 6.25],
      ["right-alt", "Alt", 1.25],
      ["right-meta", "Meta", 1.25],
      ["menu", "Menu", 1.25],
      ["right-ctrl", "Ctrl", 1.25],
    ]),
  ];
}

function functionRow(): Element[] {
  return [
    rectKey("esc", "Esc", 0, 0),
    ...keyRow(2, 0, ["F1", "F2", "F3", "F4"]),
    ...keyRow(6.5, 0, ["F5", "F6", "F7", "F8"]),
    ...keyRow(11, 0, ["F9", "F10", "F11", "F12"]),
    ...keyRow(15.5, 0, ["Print", "Scroll", "Pause"]),
  ];
}

function navigation(): Element[] {
  return [
    ...keyRow(15.5, 1.5, ["Insert", "Home", "PageUp"]),
    ...keyRow(15.5, 2.5, ["Delete", "End", "PageDown"]),
    rectKey("up", "↑", 16.5, 4.5),
    ...keyRow(15.5, 5.5, [
      ["left", "←"],
      ["down", "↓"],
      ["right", "→"],
    ]),
  ];
}

function numpad(): Element[] {
  return [
    ...keyRow(19, 1.5, [
      ["pad-num", "Num"],
      ["pad-div", "/"],
      ["pad-mul", "*"],
      ["pad-minus", "-"],
    ]),
    ...keyRow(19, 2.5, [
      ["pad-7", "7"],
      ["pad-8", "8"],
      ["pad-9", "9"],
    ]),
    rectKey("pad-plus", "+", 22, 2.5, 1, 2),
    ...keyRow(19, 3.5, [
      ["pad-4", "4"],
      ["pad-5", "5"],
      ["pad-6", "6"],
    ]),
    ...keyRow(19, 4.5, [
      ["pad-1", "1"],
      ["pad-2", "2"],
      ["pad-3", "3"],
    ]),
    rectKey("pad-enter", "Enter", 22, 4.5, 1, 2),
    ...keyRow(19, 5.5, [
      ["pad-0", "0", 2],
      ["pad-decimal", "."],
    ]),
  ];
}

type DesktopVariant = "ansi" | "iso" | "tkl" | "southpaw";

/** F20 supplies the source order and addressing for its F21 and F26 derivatives. */
export function desktop(variant: DesktopVariant) {
  const blocks = [
    ["function", functionRow()],
    ["main", mainBlock(variant === "iso")],
    ["navigation", navigation()],
    ["numpad", numpad()],
  ] as const;
  const full = blocks
    .flatMap(([group, keys]) => keys.map((key) => ({ ...key, group })))
    .map((key, index): Element => ({
      ...key,
      address: matrix(Math.floor(index / 24), index % 24),
      position: { kind: "position", layout: "main", index },
    }));
  const elements =
    variant === "tkl" ? full.filter(({ group }) => group !== "numpad") : full;
  if (variant === "southpaw") {
    for (const element of elements) {
      if (element.group === "numpad") element.pose.x -= 23.5;
    }
  }
  return nativeLayout(`fixture-${variant}`, `Synthetic ${variant}`, elements);
}
