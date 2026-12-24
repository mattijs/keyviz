import { diagnostic, KeyvizError } from "../model/diagnostics.js";
import { invert } from "./affine.js";
import type { Matrix } from "./affine.js";
import type { Bounds } from "./bounds.js";

export interface Size {
  readonly width: number;
  readonly height: number;
}

export function fitViewport(bounds: Bounds, size: Size): Matrix | null {
  const { minX, minY, maxX, maxY } = bounds;
  const { width, height } = size;
  const worldWidth = maxX - minX;
  const worldHeight = maxY - minY;
  if (
    ![minX, minY, maxX, maxY, worldWidth, worldHeight, width, height].every(
      Number.isFinite,
    ) ||
    worldWidth <= 0 ||
    worldHeight <= 0 ||
    width < 0 ||
    height < 0
  ) {
    throw new KeyvizError([
      diagnostic(
        "INVALID_VIEWPORT",
        [],
        "Fit requires finite ordered bounds and a nonnegative host size.",
      ),
    ]);
  }
  if (width === 0 || height === 0) return null;

  const scale = Math.min(width / worldWidth, height / worldHeight);
  const tx = (width - worldWidth * scale) / 2 - minX * scale;
  const ty = (height - worldHeight * scale) / 2 - minY * scale;
  const fit: Matrix = [scale, 0, 0, scale, tx, ty];
  if (!invert(fit)) {
    throw new KeyvizError([
      diagnostic(
        "INVALID_VIEWPORT",
        [],
        "Fit must produce a finite invertible transform.",
      ),
    ]);
  }
  return fit;
}
