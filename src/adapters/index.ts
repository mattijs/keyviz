import { diagnostic, KeyvizError } from "../model/diagnostics.js";
import type { Path } from "../model/diagnostics.js";
import { deepFreeze } from "../model/immutable.js";
import { readInput } from "../model/input.js";
import { validateLayout } from "../model/validate-layout.js";
import { unsupportedLayoutInput } from "./layout-input.js";
import { nativeAdapter } from "./native.js";
import type {
  AdapterRegistry,
  LayoutAdapter,
  LayoutParseResult,
  ParseLayoutOptions,
} from "./types.js";

export { nativeAdapter, parseKeymap, parseNative } from "./native.js";
export type {
  AdapterOptions,
  AdapterRegistry,
  LayoutAdapter,
  LayoutParseResult,
  ParseLayoutOptions,
} from "./types.js";
export type { Diagnostic, Result, Severity } from "../model/diagnostics.js";
export type { ValidationLimits } from "../model/native-validation.js";

export function createRegistry(
  adapters: readonly LayoutAdapter[] = [nativeAdapter],
): AdapterRegistry {
  if (!Array.isArray(adapters)) {
    throw new KeyvizError([
      diagnostic(
        "INVALID_INPUT",
        ["adapters"],
        "Supply an ordered array of adapters.",
      ),
    ]);
  }
  const ids = new Set<string>();
  const registered: LayoutAdapter[] = [];
  for (const [index, adapter] of adapters.entries()) {
    if (
      !adapter ||
      typeof adapter.detect !== "function" ||
      typeof adapter.parse !== "function"
    ) {
      throw new KeyvizError([
        diagnostic(
          "INVALID_INPUT",
          ["adapters", index],
          "Supply an adapter with detect and parse functions.",
        ),
      ]);
    }
    const { id } = adapter;
    if (
      typeof id !== "string" ||
      id.length === 0 ||
      id === "auto" ||
      ids.has(id)
    ) {
      throw new KeyvizError([
        diagnostic(
          "INVALID_INPUT",
          ["adapters", index, "id"],
          "Use a unique, nonempty adapter ID other than auto.",
        ),
      ]);
    }
    ids.add(id);
    registered.push(
      adapter === nativeAdapter
        ? adapter
        : Object.freeze({
            id,
            detect: adapter.detect.bind(adapter),
            parse: adapter.parse.bind(adapter),
          }),
    );
  }
  return Object.freeze({ adapters: Object.freeze(registered) });
}

const nativeRegistry = createRegistry();

function invalid(path: Path, message: string): LayoutParseResult {
  return {
    ok: false,
    diagnostics: [diagnostic("INVALID_INPUT", path, message)],
  };
}

export function parseLayout(
  input: unknown,
  options: ParseLayoutOptions = {},
): LayoutParseResult {
  const {
    registry = nativeRegistry,
    format = "auto",
    ...adapterOptions
  } = options;
  const prepared = readInput(input, adapterOptions.limits);
  if (!prepared.ok) return prepared;
  if (prepared.value === null || typeof prepared.value !== "object") {
    return invalid([], "Expected an object or array of layout data.");
  }
  const data = deepFreeze(prepared.value);

  let chosen: LayoutAdapter | undefined;
  if (format === "auto") {
    const matches: LayoutAdapter[] = [];
    for (const adapter of registry.adapters) {
      try {
        const detection = adapter.detect(data);
        if (detection === "match" || detection === "possible")
          matches.push(adapter);
        else if (detection !== "no")
          return invalid(
            ["format"],
            `Adapter ${adapter.id} returned an invalid detection result.`,
          );
      } catch {
        return invalid(
          ["format"],
          `Adapter ${adapter.id} could not check the input format.`,
        );
      }
    }
    if (matches.length > 1) {
      const candidates = matches.map(({ id }) => id);
      return {
        ok: false,
        candidates,
        diagnostics: [
          diagnostic(
            "AMBIGUOUS_FORMAT",
            ["format"],
            `Choose a format from ${candidates.join(", ")}.`,
          ),
        ],
      };
    }
    chosen = matches[0];
  } else {
    chosen = registry.adapters.find(({ id }) => id === format);
    if (!chosen)
      return invalid(["format"], "Choose a registered layout format.");
  }
  if (!chosen || chosen === nativeAdapter) {
    const unsupported = unsupportedLayoutInput(data);
    if (unsupported) return { ok: false, diagnostics: [unsupported] };
  }
  if (!chosen)
    return invalid(
      [],
      "No registered adapter recognizes these layout data. Supply a supported physical layout or register its adapter.",
    );

  try {
    const parsed = chosen.parse(data, adapterOptions);
    const hasErrors = parsed.diagnostics.some(
      ({ severity }) => severity === "error",
    );
    if (!parsed.ok || hasErrors) {
      const diagnostics = [...parsed.diagnostics];
      if (!hasErrors)
        diagnostics.push(
          diagnostic(
            "INVALID_INPUT",
            [],
            `Adapter ${chosen.id} did not return a layout.`,
          ),
        );
      return { ok: false, diagnostics };
    }
    if (chosen === nativeAdapter) return parsed;
    if (
      parsed.value === null ||
      typeof parsed.value !== "object" ||
      Array.isArray(parsed.value)
    ) {
      return invalid([], "Adapter must return a native layout object.");
    }
    const checked = validateLayout(parsed.value, adapterOptions.limits);
    const diagnostics = [...parsed.diagnostics, ...checked.diagnostics];
    return checked.ok
      ? { ok: true, value: checked.value, diagnostics }
      : { ok: false, diagnostics };
  } catch {
    return invalid(
      [],
      `Adapter ${chosen.id} could not parse these layout data.`,
    );
  }
}
