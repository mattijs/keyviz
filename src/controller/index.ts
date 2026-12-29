import type { AppearanceSnapshot } from "../appearance/appearance.js";
import type { ColorMode, Mode, Theme } from "../appearance/theme.js";
import { diagnostic, KeyvizError } from "../model/diagnostics.js";
import { deepFreeze } from "../model/immutable.js";
import type { DeepReadonly } from "../model/immutable.js";
import { readInput } from "../model/input.js";
import { optionFields } from "../model/option-fields.js";
import type { Id, PhysicalLayout } from "../model/types.js";
import { compileScene } from "../scene/compile.js";
import type { Scene } from "../scene/compile.js";
import { createState, reduceState } from "../state/keyboard.js";
import type {
  Action,
  KeyboardOptions as CoreOptions,
  KeyboardState,
  Patch as CorePatch,
  ViewState,
} from "../state/keyboard.js";
import { attachedViews } from "./attached-views.js";
import type { AttachedViews, PrepareView } from "./attached-views.js";
import { onKeyboardDispose } from "./disposal.js";
import type { KeyboardDisposal } from "./disposal.js";
export type KeyboardOptions = Omit<CoreOptions, "highlights">;
export type KeyboardPatch = Omit<CorePatch, "highlights">;
export type SharedState = Pick<
  ViewState,
  "layout" | "choices" | "layer" | "selected"
>;

export interface Snapshot {
  readonly revision: number;
  readonly state: SharedState;
  readonly layers: readonly Readonly<{ id: Id; name: string }>[];
  readonly layouts: readonly DeepReadonly<{
    id: Id;
    name: string;
    options: NonNullable<PhysicalLayout["options"]>;
  }>[];
  readonly appearance: AppearanceSnapshot;
  readonly scene: Scene;
}

interface ExportSceneOptions {
  readonly includeInteractionState?: boolean;
}

type Subscriber = (next: Snapshot) => void;

export interface Keyboard {
  getSnapshot(): Snapshot;
  subscribe(fn: Subscriber): () => void;
  getLayers(): Snapshot["layers"];
  getLayer(): Id | undefined;
  setLayer(id: Id): void;
  nextLayer(): void;
  previousLayer(): void;
  replaceKeymap(map: NonNullable<KeyboardOptions["keymap"]> | null): void;
  setLayout(id: Id): void;
  setChoice(option: Id, choice: Id): void;
  setColorMode(mode: ColorMode): void;
  setSystemMode(mode: Mode): void;
  setTheme(theme: Theme): void;
  configure(patch: KeyboardPatch): void;
  select(ids: readonly Id[]): void;
  exportScene(options?: ExportSceneOptions): Scene;
  dispose(): void;
}

function layerMetadata(state: KeyboardState): Snapshot["layers"] {
  return deepFreeze(
    state.keymap?.layers.map(({ id, name }) => ({ id, name })) ?? [],
  );
}

function lifecycle(message: string): never {
  throw new KeyvizError([diagnostic("INVALID_LIFECYCLE", [], message)]);
}

function exportOptions(input: ExportSceneOptions): ExportSceneOptions {
  if (!input || typeof input !== "object" || Array.isArray(input))
    throw new KeyvizError([
      diagnostic("INVALID_INPUT", [], "Supply export options as an object."),
    ]);
  const parsed = readInput(input);
  if (!parsed.ok) throw new KeyvizError(parsed.diagnostics);
  const data = parsed.value as Record<string, unknown>;
  for (const key of Object.keys(data).sort()) {
    if (key !== "includeInteractionState" || typeof data[key] !== "boolean")
      throw new KeyvizError([
        diagnostic(
          "INVALID_INPUT",
          [key],
          "Use a supported boolean export option.",
        ),
      ]);
  }
  return parsed.value as ExportSceneOptions;
}

function sharedState({
  layout,
  choices,
  layer,
  selected,
}: ViewState): SharedState {
  return Object.freeze({
    layout,
    choices,
    ...(layer === undefined ? {} : { layer }),
    selected,
  });
}

export function createKeyboard(options: KeyboardOptions): Keyboard {
  optionFields(
    options,
    [],
    ["layout", "keymap", "layer", "appearance", "systemMode"],
  );
  let current = createState(options);
  let snapshot: Snapshot = Object.freeze({
    revision: 0,
    state: sharedState(current.state),
    layers: layerMetadata(current),
    layouts: deepFreeze(
      current.layout.layouts.map(({ id, name, options }) => ({
        id,
        name: name ?? id,
        options: options ?? [],
      })),
    ),
    appearance: current.appearance,
    scene: compileScene(current),
  });
  type PrepareDelivery = (state: KeyboardState, next: Snapshot) => () => void;
  const subscribers = new Set<PrepareDelivery>();
  const disposal = new Set<() => void>();
  let notifying = false;
  let disposed = false;

  function checkActive() {
    if (disposed) lifecycle("The keyboard has been disposed.");
  }

  function checkMutation() {
    checkActive();
    if (notifying)
      lifecycle("Cannot change the keyboard during subscriber notification.");
  }

  function subscribe(prepare: PrepareDelivery) {
    checkActive();
    subscribers.add(prepare);
    return () => {
      subscribers.delete(prepare);
    };
  }

  function dispatch(action: Action) {
    checkMutation();
    const next = reduceState(current, action);
    if (
      next.state === current.state &&
      next.appearance === current.appearance &&
      next.keymap === current.keymap
    ) {
      current = next;
      return;
    }
    const candidate: Snapshot = Object.freeze({
      revision: snapshot.revision + 1,
      state:
        next.state === current.state ? snapshot.state : sharedState(next.state),
      layers:
        next.keymap === current.keymap ? snapshot.layers : layerMetadata(next),
      layouts: snapshot.layouts,
      appearance: next.appearance,
      scene: compileScene(next),
    });
    // Validate derived view scenes without mutating any view, then deliver in
    // registration order against the committed snapshot.
    const delivery = Array.from(subscribers, (prepare) =>
      prepare(next, candidate),
    );
    snapshot = candidate;
    current = next;
    notifying = true;
    const errors: unknown[] = [];
    try {
      for (const notify of delivery) {
        try {
          notify();
        } catch (error) {
          errors.push(error);
        }
      }
    } finally {
      notifying = false;
    }
    if (errors.length)
      throw new AggregateError(
        errors,
        "Keyboard subscribers failed after the snapshot committed.",
      );
  }

  const keyboard: Keyboard & AttachedViews & KeyboardDisposal = {
    getSnapshot: () => snapshot,
    getLayer: () => snapshot.state.layer,
    getLayers: () => snapshot.layers,
    subscribe(fn) {
      checkActive();
      if (typeof fn !== "function")
        throw new KeyvizError([
          diagnostic("INVALID_INPUT", [], "Supply a subscriber function."),
        ]);
      return subscribe((_state, next) => () => fn(next));
    },
    setLayer: (layer) => dispatch({ type: "setLayer", layer }),
    nextLayer: () => dispatch({ type: "nextLayer" }),
    previousLayer: () => dispatch({ type: "previousLayer" }),
    replaceKeymap: (map) => dispatch({ type: "replaceKeymap", map }),
    setLayout: (layout) => dispatch({ type: "setLayout", layout }),
    setChoice: (option, choice) =>
      dispatch({ type: "setChoice", option, choice }),
    setColorMode: (colorMode) =>
      dispatch({ type: "configure", patch: { appearance: { colorMode } } }),
    setSystemMode: (mode) => dispatch({ type: "setSystemMode", mode }),
    setTheme: (theme) =>
      dispatch({ type: "configure", patch: { appearance: { theme } } }),
    configure(patch) {
      checkMutation();
      optionFields(patch, [], ["layer", "appearance"]);
      dispatch({ type: "configure", patch });
    },
    select: (ids) => dispatch({ type: "select", ids }),
    [attachedViews]: {
      getState: () => current,
      subscribe: (prepare: PrepareView) =>
        subscribe((state, next) => prepare(state, next.scene)),
      isNotifying: () => notifying,
      checkMutation,
    },
    exportScene(input = {}) {
      checkActive();
      const { includeInteractionState } = exportOptions(input);
      return includeInteractionState || !current.state.selected.length
        ? snapshot.scene
        : compileScene(reduceState(current, { type: "select", ids: [] }));
    },
    [onKeyboardDispose](cleanup) {
      checkActive();
      disposal.add(cleanup);
      return () => {
        disposal.delete(cleanup);
      };
    },
    dispose() {
      if (disposed) return;
      checkMutation();
      disposed = true;
      subscribers.clear();
      const cleanups = [...disposal];
      disposal.clear();
      for (const cleanup of cleanups) cleanup();
    },
  };
  return keyboard;
}
