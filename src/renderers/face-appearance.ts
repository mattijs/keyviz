import type { SceneElement } from "../scene/compile.js";

export function faceAppearance(
  { paint, selected, hovered, pressed }: SceneElement,
  faceSpan: number,
) {
  const extra = pressed ? (paint.bevel === 0 ? 0.025 : 0) : hovered ? 0.015 : 0;
  const edgeWidth = Math.min(
    (selected ? Math.max(paint.strokeWidth + 0.02, 0.04) : paint.strokeWidth) +
      extra,
    faceSpan / 2,
  );
  // Keep the fitted face and legend clips fixed; pressing sinks the raised surface.
  return {
    depth: pressed ? 0 : paint.bevel,
    edgeColor: selected ? paint.selected : paint.stroke,
    edgeWidth,
  };
}

export function focusBacking(focus: string) {
  // Choose the higher-contrast neutral against the palette's focus color.
  const channel = (offset: number) => {
    const value = Number.parseInt(focus.slice(offset, offset + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  const luminance =
    0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
  return luminance > Math.sqrt(0.0525) - 0.05 ? "#000000" : "#FFFFFF";
}
