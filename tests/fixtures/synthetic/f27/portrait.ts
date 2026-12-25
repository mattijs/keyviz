import { matrix, nativeLayout, rectKey } from "../builders.js";

/** F27 uses row-major addresses on two columns and eight rows. */
export function portrait() {
  const elements = Array.from({ length: 8 }, (_, row) =>
    [0, 1].map((col) => ({
      ...rectKey(`r${row + 1}c${col + 1}`, String(2 * row + col + 1), col, row),
      address: matrix(row, col),
    })),
  ).flat();
  return nativeLayout(
    "fixture-portrait",
    "Synthetic portrait macro pad",
    elements,
  );
}
