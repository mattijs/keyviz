import { Diagnostics, diagnostic } from "./diagnostics.js";
import type { Path, Result } from "./diagnostics.js";
import type { DeepReadonly } from "./immutable.js";
import type {
  Binding,
  BindingTarget,
  KeymapDocument,
  LayoutDocument,
} from "./types.js";

function targetKey(target: BindingTarget, ordinal?: number): string {
  switch (target.kind) {
    case "matrix":
      return `matrix:${target.row},${target.col}`;
    case "encoder":
      return `encoder:${target.index}`;
    case "position":
      return `position:${ordinal}:${target.index}`;
    case "element":
      return `element:${ordinal}:${target.id}`;
  }
}

type Declaration = { elementId: string; path: Path };
type NamedBindingIndex = {
  ordinal: number;
  declarations: ReadonlyMap<string, readonly Declaration[]>;
};

export interface BindingIndex {
  readonly layoutId: string;
  readonly layouts: ReadonlyMap<string, NamedBindingIndex>;
  // A turn-only encoder can be found by ID, but has no valid press target.
  readonly targets: ReadonlyMap<string, "supported" | "turn-only">;
}

export function bindingTargetKey(
  index: BindingIndex,
  target: BindingTarget,
): string | undefined {
  if (target.kind === "element" || target.kind === "position") {
    const layout = index.layouts.get(target.layout);
    return layout ? targetKey(target, layout.ordinal) : undefined;
  }
  return targetKey(target);
}

/** Index a validated layout, including its inactive alternatives. */
export function indexBindings(
  layout: DeepReadonly<LayoutDocument>,
): BindingIndex {
  const targets = new Map<string, "supported" | "turn-only">();
  const layouts = new Map<string, NamedBindingIndex>();
  for (const [layoutIndex, physical] of layout.layouts.entries()) {
    const declarations = new Map<string, Declaration[]>();
    layouts.set(physical.id, { ordinal: layoutIndex, declarations });
    for (const [index, element] of physical.elements.entries()) {
      if (element.kind !== "key" && element.kind !== "encoder") continue;
      const { id, address, position, encoder } = element;
      const path = ["layouts", layoutIndex, "elements", index];
      const elementKey = targetKey(
        { kind: "element", layout: physical.id, id },
        layoutIndex,
      );
      targets.set(
        elementKey,
        element.kind === "key" || address ? "supported" : "turn-only",
      );
      declarations.set(elementKey, [{ elementId: id, path: [...path, "id"] }]);

      for (const [field, target] of [
        ["address", address],
        ["position", position],
        ["encoder", encoder],
      ] as const) {
        if (!target) continue;
        const key = targetKey(target, layoutIndex);
        targets.set(key, "supported");
        const declaration = { elementId: id, path: [...path, field] };
        const matches = declarations.get(key);
        if (matches) matches.push(declaration);
        else declarations.set(key, [declaration]);
      }
    }
  }
  return { layoutId: layout.id, layouts, targets };
}

export interface ElementBindings {
  readonly press?: DeepReadonly<Binding>;
  readonly turn?: DeepReadonly<Binding>;
}

export type ResolvedBindings = ReadonlyMap<
  string,
  ReadonlyMap<string, ElementBindings>
>;

/** Resolve every layer for the named layout and the caller's validated active IDs. */
export function resolveBindings(
  index: BindingIndex,
  layoutId: string,
  activeElementIds: ReadonlySet<string>,
  keymap: DeepReadonly<KeymapDocument> | null = null,
): Result<ResolvedBindings> {
  const declared = index.layouts.get(layoutId)?.declarations;
  if (!declared) {
    return {
      ok: false,
      diagnostics: [
        diagnostic("UNKNOWN_LAYOUT", ["layout"], "Choose a declared layout."),
      ],
    };
  }
  if (keymap && keymap.layoutId !== index.layoutId) {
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

  const active = new Map<string, Declaration[]>();
  for (const [key, candidates] of declared) {
    const matches = candidates.filter(({ elementId }) =>
      activeElementIds.has(elementId),
    );
    if (matches.length) active.set(key, matches);
  }

  const resolved = new Map<string, Map<string, ElementBindings>>();
  const compatibility = new Diagnostics();
  const diagnostics = new Diagnostics();
  const referenced = new Set<string>();
  for (const [layerIndex, layer] of (keymap?.layers ?? []).entries()) {
    const actions = new Map<string, ElementBindings>();
    const targets = new Set<string>();
    resolved.set(layer.id, actions);
    for (const [bindingIndex, binding] of layer.bindings.entries()) {
      const key = bindingTargetKey(index, binding.target);
      const path = ["layers", layerIndex, "bindings", bindingIndex, "target"];
      if (key === undefined) {
        compatibility.error(
          "UNKNOWN_TARGET",
          path,
          "Target is absent from the layout document.",
        );
        continue;
      }
      if (targets.has(key)) {
        diagnostics.error(
          "DUPLICATE_BINDING",
          path,
          "A layer can bind each target only once.",
        );
        continue;
      }
      targets.add(key);
      referenced.add(key);
      if (!declared.has(key)) {
        if (index.targets.has(key)) {
          compatibility.error(
            "INCOMPATIBLE_KEYMAP",
            path,
            "Target is absent from the chosen layout.",
          );
        } else
          compatibility.error(
            "UNKNOWN_TARGET",
            path,
            "Target is absent from the layout document.",
          );
        continue;
      }
      if (index.targets.get(key) === "turn-only") {
        compatibility.error(
          "INVALID_INPUT",
          path,
          "Encoder has no press address.",
        );
        continue;
      }

      const matches = active.get(key);
      if (!matches) continue; // A declaration exists, but the binding is dormant.
      if (matches.length > 1) {
        diagnostics.error(
          "AMBIGUOUS_TARGET",
          path,
          "Target matches multiple active elements.",
        );
        continue;
      }
      const { elementId } = matches[0]!;
      const previous = actions.get(elementId);
      const action = binding.target.kind === "encoder" ? "turn" : "press";
      if (previous?.[action]) {
        diagnostics.error(
          "DUPLICATE_BINDING",
          path,
          "Active element already has this action in the layer.",
        );
        continue;
      }
      actions.set(elementId, { ...previous, [action]: binding });
    }
  }
  const compatible = compatibility.result(resolved);
  if (!compatible.ok) return compatible;

  for (const [key, candidates] of active) {
    if (referenced.has(key)) continue;
    for (let i = 1; i < candidates.length; i++) {
      diagnostics.warning(
        "DUPLICATE_ADDRESS",
        candidates[i]!.path,
        "Address is shared by active elements.",
      );
    }
  }
  return diagnostics.result(resolved);
}
