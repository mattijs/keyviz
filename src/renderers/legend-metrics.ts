import type { Scene } from "../scene/compile.js";
import type { ResolvedLegend } from "../scene/legends.js";

// Use a normal-sized line for shaping, independent of the fitted viewport.
const fontSize = 100;
const minimumFit = 0.75;
const advanceAllowance = 0.025 * fontSize;

export function styleLegendText(node: SVGTextElement | HTMLSpanElement) {
  Object.assign(node.style, {
    font: `normal ${fontSize}px/1.2 system-ui, sans-serif`,
    fontKerning: "normal",
    fontOpticalSizing: "none", // The shaping size is not the displayed size.
    letterSpacing: "normal",
    wordSpacing: "normal",
    textTransform: "none",
    whiteSpace: "pre",
    direction: "ltr",
    unicodeBidi: "plaintext",
  });
}

type LineMetrics = { advance: number; baseline: number };

export function createLegendMetrics(document: Document) {
  let lines = new Map<string, LineMetrics>();
  return {
    measure(scene: Scene) {
      const next = new Map<string, LineMetrics>();
      const missing = new Map<
        string,
        { line: HTMLSpanElement; marker: HTMLSpanElement }
      >();
      for (const element of scene.elements) {
        for (const { text } of element.legends) {
          const cached = lines.get(text);
          if (cached) {
            next.set(text, cached);
          } else if (!missing.has(text)) {
            const line = document.createElement("span");
            line.style.cssText =
              "all: initial; display: block; width: max-content";
            styleLegendText(line);
            const marker = document.createElement("span");
            marker.style.cssText =
              "all: initial; display: inline-block; width: 0; height: 0; vertical-align: baseline";
            line.append(text, marker);
            missing.set(text, { line, marker });
          }
        }
      }
      if (missing.size) {
        const probe = document.createElement("div");
        probe.setAttribute("aria-hidden", "true");
        probe.style.cssText =
          "all: initial; position: fixed; inset: 0 auto auto 0; width: 0; height: 0; overflow: hidden; visibility: hidden; contain: strict";
        for (const { line } of missing.values()) probe.append(line);
        // Batch every write before reading; the renderer may be mounted off-document.
        (document.body ?? document.documentElement).append(probe);
        try {
          for (const [text, { line, marker }] of missing) {
            const { width, top, height } = line.getBoundingClientRect();
            // The bottom of a zero-height inline-block sits on the alphabetic baseline.
            const baseline =
              marker.getBoundingClientRect().top - (top + height / 2);
            next.set(text, { advance: width, baseline });
          }
        } finally {
          probe.remove();
        }
      }
      lines = next;
    },
    fit(legend: ResolvedLegend) {
      const { advance, baseline } = lines.get(legend.text)!;
      const naturalScale = legend.fontSize / fontSize;
      // Allow for small shaping/rounding differences between SVG and HTML.
      const width = (advance + advanceAllowance) * naturalScale;
      const scale =
        naturalScale * Math.max(minimumFit, Math.min(1, legend.box.w / width));
      return { scale, baseline };
    },
  };
}
