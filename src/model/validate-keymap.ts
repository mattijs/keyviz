import { bindingTargetKey, indexBindings } from "./bindings.js";
import type { BindingIndex } from "./bindings.js";
import { Diagnostics, diagnostic } from "./diagnostics.js";
import type { Path, Result } from "./diagnostics.js";
import type { DeepReadonly } from "./immutable.js";
import {
  addId,
  array,
  checkIndex,
  checkLegendColors,
  checkLegendLimits,
  CountBudget,
  readNative,
  record,
} from "./native-validation.js";
import type { SemanticLimits, ValidationLimits } from "./native-validation.js";
import { validateKeymapStructure } from "./structure.js";
import type {
  Binding,
  BindingTarget,
  KeymapDocument,
  LayoutDocument,
} from "./types.js";

function checkKeymapLimits(
  input: unknown,
  limits: SemanticLimits,
  diagnostics: Diagnostics,
): void {
  const layers = array(record(input)?.layers);
  if (layers.length > limits.maxLayers) {
    diagnostics.error(
      "INPUT_LIMIT",
      ["layers"],
      "Document exceeds the layer limit.",
    );
    return;
  }
  const bindingBudget = new CountBudget(
    limits.maxBindings,
    "Document exceeds the total binding limit.",
    diagnostics,
  );
  const legendBudget = new CountBudget(
    limits.maxLegendEntries,
    "Document exceeds the total legend limit.",
    diagnostics,
  );
  for (const [layerIndex, layer] of layers.entries()) {
    const path = ["layers", layerIndex, "bindings"];
    const bindings = array(record(layer)?.bindings);
    if (!bindingBudget.check(bindings.length, path)) continue;
    for (const [bindingIndex, binding] of bindings.entries()) {
      checkLegendLimits(
        array(record(binding)?.legends),
        [...path, bindingIndex, "legends"],
        limits.maxLegendLength,
        legendBudget,
        diagnostics,
      );
    }
  }
}

function checkTargetIndex(
  target: BindingTarget,
  path: Path,
  diagnostics: Diagnostics,
): boolean {
  if (target.kind === "element") return true;
  if (target.kind === "matrix") {
    const row = checkIndex(target.row, [...path, "row"], diagnostics);
    const col = checkIndex(target.col, [...path, "col"], diagnostics);
    return row && col;
  }
  return checkIndex(target.index, [...path, "index"], diagnostics);
}

const pressFields = ["tap", "hold", "raw", "legends"] as const;

function checkBindingAction(
  binding: Binding,
  path: Path,
  diagnostics: Diagnostics,
): void {
  if (binding.target.kind === "encoder") {
    if (binding.turn?.ccw === undefined && binding.turn?.cw === undefined) {
      diagnostics.error(
        "INVALID_INPUT",
        [...path, "turn"],
        "Encoder turn must supply at least one direction.",
      );
    }
    for (const field of [...pressFields, "transparent", "disabled"] as const) {
      if (binding[field] !== undefined) {
        diagnostics.error(
          "INVALID_INPUT",
          [...path, field],
          "Encoder turns accept only turn actions.",
        );
      }
    }
    return;
  }

  if (binding.turn !== undefined) {
    diagnostics.error(
      "INVALID_INPUT",
      [...path, "turn"],
      "A turn action requires an encoder target.",
    );
  }
  if (binding.transparent || binding.disabled) {
    if (binding.transparent && binding.disabled) {
      diagnostics.error(
        "INVALID_INPUT",
        path,
        "Choose either a transparent or a disabled binding.",
      );
    }
    for (const field of pressFields) {
      if (binding[field] !== undefined) {
        diagnostics.error(
          "INVALID_INPUT",
          [...path, field],
          "Transparent and disabled bindings carry no press fields.",
        );
      }
    }
  } else if (
    binding.turn === undefined &&
    pressFields.every((field) => binding[field] === undefined)
  ) {
    diagnostics.error(
      "INVALID_INPUT",
      path,
      "Press binding must provide a tap, hold, raw action or legends.",
    );
  }
}

/** Validate every keymap layer against all named layouts and alternatives. */
export function validateKeymap(
  input: unknown,
  layout: DeepReadonly<LayoutDocument>,
  limits: Partial<ValidationLimits> = {},
  bindingIndex?: BindingIndex,
): Result<KeymapDocument> {
  const native = readNative(
    input,
    limits,
    validateKeymapStructure,
    checkKeymapLimits,
  );
  if (!native.ok) return native;
  const { document } = native.value;
  if (document.layoutId !== layout.id) {
    return {
      ok: false,
      diagnostics: [
        diagnostic(
          "INCOMPATIBLE_KEYMAP",
          ["layoutId"],
          "Keymap must name this layout document.",
        ),
      ],
    };
  }

  const index = bindingIndex ?? indexBindings(layout);
  const diagnostics = new Diagnostics();
  const ids = new Set<string>();
  for (const [layerIndex, layer] of document.layers.entries()) {
    const layerPath = ["layers", layerIndex];
    addId(ids, layer.id, [...layerPath, "id"], diagnostics);
    const usedTargets = new Set<string>();
    for (const [bindingIndex, binding] of layer.bindings.entries()) {
      const path = [...layerPath, "bindings", bindingIndex];
      checkBindingAction(binding, path, diagnostics);
      checkLegendColors(binding.legends, [...path, "legends"], diagnostics);

      const targetPath = [...path, "target"];
      if (!checkTargetIndex(binding.target, targetPath, diagnostics)) continue;
      const key = bindingTargetKey(index, binding.target);
      if (key !== undefined && usedTargets.has(key)) {
        diagnostics.error(
          "DUPLICATE_BINDING",
          targetPath,
          "A layer can bind each target only once.",
        );
        continue;
      }
      const target = key === undefined ? undefined : index.targets.get(key);
      if (key === undefined || !target) {
        diagnostics.error(
          "UNKNOWN_TARGET",
          targetPath,
          "Target is absent from the layout document.",
        );
      } else {
        usedTargets.add(key);
        if (target === "turn-only") {
          diagnostics.error(
            "INVALID_INPUT",
            targetPath,
            "Encoder has no press address.",
          );
        }
      }
    }
  }
  return diagnostics.result(document);
}
