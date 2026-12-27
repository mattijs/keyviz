import { DomRenderer } from "./dom-mount.js";
import { createHtmlView } from "./html-drawing.js";
import type { HtmlKey } from "./html-drawing.js";

export type { KeyEvent, MountOptions, RendererCapabilities } from "./types.js";

/** A responsive, flat HTML view. Load keyviz/renderers/html.css with it. */
export class HtmlRenderer extends DomRenderer<HtmlKey> {
  constructor() {
    super("HTML", createHtmlView);
  }
}
