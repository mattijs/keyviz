import { expect, test } from "vitest";
import { insetHighlightContour } from "../../src/renderers/highlight-contour.js";

// The notch has an inward turn. Its shifted edges must meet inside the
// original contour, not move the outer and reentrant corners the same way.
test("insetHighlightContour follows both legs and the inside corner of the ISO contour", () => {
  const points = [
    { x: 0, y: 0 },
    { x: 1.5, y: 0 },
    { x: 1.5, y: 2 },
    { x: 0.5, y: 2 },
    { x: 0.5, y: 1 },
    { x: 0, y: 1 },
  ];
  const inset = insetHighlightContour({ type: "polygon", points }, 0.125);
  for (const [i, [x, y]] of [
    [0.125, 0.125],
    [1.375, 0.125],
    [1.375, 1.875],
    [0.625, 1.875],
    [0.625, 0.875],
    [0.125, 0.875],
  ].entries()) {
    expect(inset[i]!.x).toBeCloseTo(x!);
    expect(inset[i]!.y).toBeCloseTo(y!);
  }
});
