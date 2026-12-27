import { DomRenderer } from "./dom-mount.js";
import { createSvgView } from "./svg-drawing.js";
import type { SvgKey } from "./svg-drawing.js";

export type { KeyEvent, MountOptions, RendererCapabilities } from "./types.js";

/** A responsive, flat SVG view of a compiled scene. */
export class SvgRenderer extends DomRenderer<SvgKey> {
  constructor() {
    super("SVG", createSvgView);
  }
}
