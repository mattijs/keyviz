import { diagnostic } from "../model/diagnostics.js";
import type { Diagnostic, Path } from "../model/diagnostics.js";

/** Explain unsupported input shapes for the built-in physical importers only. */
export function unsupportedLayoutInput(
  input: unknown,
  path: Path = [],
): Diagnostic | undefined {
  if (Array.isArray(input))
    return diagnostic(
      "INVALID_INPUT",
      path,
      "Standalone KLE rows and other bare arrays are not supported. Supply a native layout object or a resolved board definition.",
    );
  if (
    input !== null &&
    typeof input === "object" &&
    Object.hasOwn(input, "layers")
  )
    return diagnostic(
      "INVALID_INPUT",
      [...path, "layers"],
      "Logical layers are not a physical layout. Supply a separate native layout or resolved board definition without layers.",
    );
}
