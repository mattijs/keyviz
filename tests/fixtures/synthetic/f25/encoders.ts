import type {
  Binding,
  Element,
  KeymapDocument,
} from "../../../../src/model/types.js";
import { matrix, nativeLayout, rectKey } from "../builders.js";

function rotary(
  id: string,
  label: string,
  x: number,
  y: number,
  index: number,
): Element {
  return {
    id,
    kind: "encoder",
    pose: { x, y },
    shape: { type: "circle", center: { x: 0.5, y: 0.5 }, radius: 0.5 },
    address: matrix(y, x),
    encoder: { kind: "encoder", index },
    legends: [{ text: label, anchor: "center" }],
  };
}

/** F25 keeps push addresses separate from CW and CCW actions for two encoders. */
export function encoders() {
  const layout = nativeLayout("fixture-encoders", "Synthetic dual encoders", [
    rotary("encoder-volume", "Vol", 0, 0, 0),
    rectKey("mode", "Mode", 1.5, 0),
    rectKey("confirm", "Confirm", 1.5, 1),
    rotary("encoder-zoom", "Zoom", 3, 1, 1),
  ]);
  function bindings(volumeCw: string): Binding[] {
    return [
      { target: matrix(0, 0), tap: "Mute" },
      {
        target: { kind: "encoder", index: 0 },
        turn: { cw: volumeCw, ccw: "Volume-" },
      },
      { target: matrix(1, 3), tap: "ResetZoom" },
      {
        target: { kind: "encoder", index: 1 },
        turn: { cw: "Zoom+", ccw: "Zoom-" },
      },
    ];
  }
  const keymap: KeymapDocument = {
    schemaVersion: 1,
    layoutId: layout.id,
    layers: [
      { id: "base", name: "Base", bindings: bindings("Volume+") },
      { id: "alternate", name: "Alternate", bindings: bindings("NextTrack") },
    ],
  };
  return { layout, keymap };
}
