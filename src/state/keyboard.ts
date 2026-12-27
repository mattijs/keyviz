import {
  resolveAppearance,
  restoreAppearance,
} from "../appearance/appearance.js";
import type {
  AppearanceInput,
  AppearanceSnapshot,
} from "../appearance/appearance.js";
import { resolveHighlights } from "../appearance/highlights.js";
import type { Highlight } from "../appearance/highlights.js";
import type { Mode } from "../appearance/theme.js";
import { diagnostic, KeyvizError } from "../model/diagnostics.js";
import type { Path } from "../model/diagnostics.js";
import { sameData } from "../model/immutable.js";
import { readInput } from "../model/input.js";
import {
  activePhysicalLayout,
  createState as createModelState,
  ownModelState,
  reduceState as reduceModelState,
  shareModelConfiguration,
} from "../model/view-state.js";
import type {
  Action as ModelAction,
  KeyboardOptions as ModelOptions,
  KeyboardState as ModelState,
  ViewState as ModelView,
} from "../model/view-state.js";

export interface ViewState extends ModelView {
  readonly highlights: readonly Highlight[];
}

export interface KeyboardOptions extends ModelOptions {
  readonly appearance?: AppearanceInput;
  readonly systemMode?: Mode;
  readonly highlights?: readonly Highlight[];
}

/** Input accepted from an older model snapshot or from serialized state. */
export interface StateInput extends ModelState {
  readonly state: ModelView & { readonly highlights?: readonly Highlight[] };
  readonly appearance?: AppearanceInput;
  readonly systemMode?: Mode;
}

export interface KeyboardState extends StateInput {
  readonly state: ViewState;
  readonly appearance: AppearanceSnapshot;
  readonly systemMode: Mode;
}

export interface Patch {
  readonly layer?: string;
  readonly appearance?: AppearanceInput;
  readonly highlights?: readonly Highlight[];
}

export type Action =
  | ModelAction
  | { type: "setSystemMode"; mode: Mode }
  | { type: "configure"; patch: Patch }
  | { type: "setHighlights"; highlights: readonly Highlight[] };

const snapshots = new WeakSet<StateInput>();

function reject(code: string, path: Path, message: string): never {
  throw new KeyvizError([diagnostic(code, path, message)]);
}

function snapshot(
  model: ModelState,
  appearance: AppearanceSnapshot,
  systemMode: Mode,
  highlights: readonly Highlight[],
): KeyboardState {
  const view: StateInput["state"] = model.state;
  const state =
    view.highlights === highlights
      ? (view as ViewState)
      : Object.freeze({ ...view, highlights });
  const next = Object.freeze({ ...model, state, appearance, systemMode });
  shareModelConfiguration(next, model);
  snapshots.add(next);
  return next;
}

export function createState(options: KeyboardOptions): KeyboardState {
  const model = createModelState(options);
  const systemMode =
    options.systemMode === undefined ? "light" : options.systemMode;
  const appearance = resolveAppearance(
    model.layout,
    options.appearance,
    systemMode,
  );
  const highlights = resolveHighlights(
    options.highlights,
    activePhysicalLayout(model),
    appearance.theme,
  );
  return snapshot(model, appearance, systemMode, highlights);
}

export function defaultViewState(
  layout: ModelOptions["layout"],
  keymap?: ModelOptions["keymap"],
): ViewState {
  return createState({ layout, ...(keymap === undefined ? {} : { keymap }) })
    .state;
}

function own(input: StateInput): KeyboardState {
  if (snapshots.has(input)) return input as KeyboardState;
  const model = ownModelState(input);
  const systemMode =
    input.systemMode === undefined ? "light" : input.systemMode;
  const appearance = restoreAppearance(
    model.layout,
    input.appearance,
    systemMode,
  );
  const highlights = resolveHighlights(
    input.state.highlights,
    activePhysicalLayout(model),
    appearance.theme,
  );
  return snapshot(model, appearance, systemMode, highlights);
}

function readPatch(input: Patch): Patch {
  if (input === null || typeof input !== "object" || Array.isArray(input))
    reject("INVALID_INPUT", ["patch"], "Supply a configure patch object.");
  const parsed = readInput(input);
  if (!parsed.ok) {
    throw new KeyvizError(
      parsed.diagnostics.map(({ path, ...entry }) => ({
        ...entry,
        path: path ?? "",
        code: /^\/appearance(?:\/|$)/.test(path ?? "")
          ? "INVALID_APPEARANCE"
          : /^\/highlights(?:\/|$)/.test(path ?? "")
            ? "INVALID_HIGHLIGHT"
            : entry.code,
      })),
    );
  }
  const fields = ["layer", "appearance", "highlights"];
  const patch = parsed.value as Patch;
  for (const key of Object.keys(patch).sort()) {
    if (!fields.includes(key))
      reject("INVALID_INPUT", [key], "Choose a supported configure field.");
  }
  return patch;
}

function configure(current: KeyboardState, patch: Patch): KeyboardState {
  const model =
    patch.layer === undefined
      ? current
      : reduceModelState(current, { type: "setLayer", layer: patch.layer });
  const { systemMode, appearance: previous } = current;
  const appearance =
    patch.appearance === undefined
      ? previous
      : resolveAppearance(
          current.layout,
          patch.appearance,
          systemMode,
          previous,
        );
  const oldGroups = current.state.highlights;
  const proposed =
    patch.highlights === undefined && appearance.theme === previous.theme
      ? oldGroups
      : resolveHighlights(
          patch.highlights === undefined ? oldGroups : patch.highlights,
          activePhysicalLayout(model),
          appearance.theme,
        );
  const highlights = sameData(proposed, oldGroups) ? oldGroups : proposed;
  if (model === current && appearance === previous && highlights === oldGroups)
    return current;
  return snapshot(model, appearance, systemMode, highlights);
}

export function reduceState(input: StateInput, action: Action): KeyboardState {
  const current = own(input);
  if (!action || typeof action !== "object")
    reject("INVALID_INPUT", [], "Supply an action object.");
  const { appearance, systemMode, state } = current;
  switch (action.type) {
    case "configure":
      return configure(current, readPatch(action.patch));
    case "setHighlights":
      if (action.highlights === undefined)
        reject(
          "INVALID_HIGHLIGHT",
          ["highlights"],
          "Supply an ordered highlight array.",
        );
      return configure(current, { highlights: action.highlights });
    case "setSystemMode": {
      const { mode } = action;
      if (mode !== "light" && mode !== "dark")
        reject(
          "INVALID_APPEARANCE",
          ["systemMode"],
          "Choose a light or dark system mode.",
        );
      if (mode === systemMode) return current;
      return snapshot(
        current,
        resolveAppearance(current.layout, undefined, mode, appearance),
        mode,
        state.highlights,
      );
    }
    default: {
      const next = reduceModelState(current, action);
      if (next === current) return current;
      const highlights =
        next.state.layout === state.layout
          ? state.highlights
          : Object.freeze(
              state.highlights.filter(({ query }) => query !== undefined),
            );
      return snapshot(next, appearance, systemMode, highlights);
    }
  }
}
