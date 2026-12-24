import { diagnostic } from "../model/diagnostics.js";
import type { Result } from "../model/diagnostics.js";
import type { DeepReadonly } from "../model/immutable.js";
import type { ValidationLimits } from "../model/native-validation.js";
import type { KeymapDocument, LayoutDocument } from "../model/types.js";
import { validateKeymap } from "../model/validate-keymap.js";
import { validateLayout } from "../model/validate-layout.js";
import type { AdapterOptions, LayoutAdapter } from "./types.js";

export { validateLayout as parseNative } from "../model/validate-layout.js";

export function parseKeymap(
  input: unknown,
  layout: DeepReadonly<LayoutDocument>,
  limits?: Partial<ValidationLimits>,
): Result<KeymapDocument> {
  if (layout === null || typeof layout !== "object") {
    return {
      ok: false,
      diagnostics: [
        diagnostic(
          "INVALID_INPUT",
          ["layout"],
          "Supply a native layout document for this keymap.",
        ),
      ],
    };
  }
  const physical = validateLayout(layout);
  if (!physical.ok) return physical;
  return validateKeymap(input, physical.value, limits);
}

export const nativeAdapter: LayoutAdapter = Object.freeze({
  id: "native",
  detect(input: unknown) {
    if (
      input === null ||
      typeof input !== "object" ||
      Array.isArray(input) ||
      Object.hasOwn(input, "layers")
    )
      return "no";
    const versioned = Object.hasOwn(input, "schemaVersion");
    const layouts = Object.getOwnPropertyDescriptor(input, "layouts");
    if (layouts && "value" in layouts && Array.isArray(layouts.value)) {
      return versioned ? "match" : "possible";
    }
    return versioned &&
      Object.hasOwn(input, "defaultLayout") &&
      Object.hasOwn(input, "units")
      ? "possible"
      : "no";
  },
  parse(input: unknown, options?: AdapterOptions) {
    // The adapter receives already decoded data. parseNative accepts JSON text.
    if (typeof input === "string") {
      return {
        ok: false as const,
        diagnostics: [
          diagnostic("INVALID_INPUT", [], "Expected a native layout object."),
        ],
      };
    }
    return validateLayout(input, options?.limits);
  },
});
