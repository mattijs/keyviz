import type {
  AppearanceSnapshot,
  Appearance,
} from "../appearance/appearance.js";
import type { Highlight } from "../appearance/highlights.js";
import type { ColorMode, Mode, Theme } from "../appearance/theme.js";
import { diagnostic, KeyvizError } from "../model/diagnostics.js";
import { deepFreeze } from "../model/immutable.js";
import type { DeepReadonly } from "../model/immutable.js";
import { readInput } from "../model/input.js";
import type { Id, PhysicalLayout } from "../model/types.js";
import { compileScene } from "../scene/compile.js";
import type { Scene } from "../scene/compile.js";
import { createState, reduceState } from "../state/keyboard.js";
import type {
  Action,
  KeyboardOptions,
  KeyboardState,
  Patch,
  ViewState,
} from "../state/keyboard.js";
import { onKeyboardDispose } from "./disposal.js";
import type { KeyboardDisposal } from "./disposal.js";
import { viewInteraction } from "./view-interaction.js";
import type {
  ViewInteraction,
  ViewInteractionOwner,
} from "./view-interaction.js";

export interface Snapshot {
  readonly revision: number;
  readonly state: ViewState;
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
  readonly includeHighlights?: boolean;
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
  setStyle(style: Appearance["style"]): void;
  configure(patch: Patch): void;
  setHighlights(highlights: readonly Highlight[]): void;
  select(ids: readonly Id[]): void;
  setPressed(ids: readonly Id[]): void;
  setHover(id?: Id): void;
  setFocus(id?: Id): void;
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
    if (
      (key !== "includeInteractionState" && key !== "includeHighlights") ||
      typeof data[key] !== "boolean"
    )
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

export function createKeyboard(options: KeyboardOptions): Keyboard {
  let current = createState(options);
  let snapshot: Snapshot = Object.freeze({
    revision: 0,
    state: current.state,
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
  const subscribers = new Set<Subscriber>();
  const disposal = new Set<() => void>();
  const viewPresses = new Map<object, readonly Id[]>();
  let hostPressed: readonly Id[] = [];
  const owners: { focused?: object; hovered?: object } = {};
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

  function commit(next: KeyboardState, updateOwners?: () => void) {
    const visible =
      next.state !== current.state ||
      next.appearance !== current.appearance ||
      next.keymap !== current.keymap;
    const previous = snapshot;
    if (visible) {
      snapshot = Object.freeze({
        revision: previous.revision + 1,
        state: next.state,
        layers:
          next.keymap === current.keymap
            ? previous.layers
            : layerMetadata(next),
        layouts: previous.layouts,
        appearance: next.appearance,
        scene: compileScene(next),
      });
    }
    current = next;
    updateOwners?.();
    if (!visible) return;
    notifying = true;
    const errors: unknown[] = [];
    // Capture the listeners present at commit; new subscriptions do not replay.
    const delivery = Array.from(subscribers);
    try {
      for (const subscriber of delivery) {
        try {
          subscriber(snapshot);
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

  function dispatch(action: Action) {
    checkMutation();
    const next = reduceState(current, action);
    const previous = current.state;
    commit(next, () => {
      if (next.state.pressed !== previous.pressed) {
        const remaining = new Set(next.state.pressed);
        hostPressed = hostPressed.filter((id) => remaining.has(id));
        for (const [view, ids] of viewPresses) {
          const kept = ids.filter((id) => remaining.has(id));
          if (kept.length) viewPresses.set(view, kept);
          else viewPresses.delete(view);
        }
      }
      if (action.type === "setFocus" || next.state.focused === undefined)
        delete owners.focused;
      if (action.type === "setHover" || next.state.hovered === undefined)
        delete owners.hovered;
    });
  }

  function pressedIds(
    host: readonly Id[],
    changedView?: object,
    ids: readonly Id[] = [],
  ) {
    const union = new Set(host);
    for (const [view, pressed] of viewPresses) {
      if (view !== changedView) for (const id of pressed) union.add(id);
    }
    for (const id of ids) union.add(id);
    return [...union];
  }

  function applyViewInteraction(view: object, change: ViewInteraction) {
    if (disposed) return;
    if (change.type === "detach" && notifying) {
      // A subscriber may detach a view; reconcile after that delivery ends.
      void Promise.resolve().then(() => applyViewInteraction(view, change));
      return;
    }
    checkMutation();
    if (change.type === "pressed" || change.type === "detach") {
      const ids = change.type === "pressed" ? change.ids : [];
      let next = reduceState(current, {
        type: "setPressed",
        ids: pressedIds(hostPressed, view, ids),
      });
      const focus = change.type === "detach" && owners.focused === view;
      const hover = change.type === "detach" && owners.hovered === view;
      if (focus) next = reduceState(next, { type: "setFocus" });
      if (hover) next = reduceState(next, { type: "setHover" });
      commit(next, () => {
        if (ids.length) viewPresses.set(view, ids);
        else viewPresses.delete(view);
        if (focus) delete owners.focused;
        if (hover) delete owners.hovered;
      });
    } else {
      const { type, id, active } = change;
      if (!active && (owners[type] !== view || current.state[type] !== id))
        return;
      const next = reduceState(current, {
        type: type === "focused" ? "setFocus" : "setHover",
        ...(active ? { id } : {}),
      });
      commit(next, () => {
        if (active) owners[type] = view;
        else delete owners[type];
      });
    }
  }

  const keyboard: Keyboard & ViewInteractionOwner & KeyboardDisposal = {
    getSnapshot: () => snapshot,
    getLayer: () => snapshot.state.layer,
    getLayers: () => snapshot.layers,
    subscribe(fn) {
      checkActive();
      if (typeof fn !== "function")
        throw new KeyvizError([
          diagnostic("INVALID_INPUT", [], "Supply a subscriber function."),
        ]);
      const subscriber: Subscriber = (next) => fn(next);
      subscribers.add(subscriber);
      return () => {
        subscribers.delete(subscriber);
      };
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
    setStyle: (style) =>
      dispatch({ type: "configure", patch: { appearance: { style } } }),
    configure: (patch) => dispatch({ type: "configure", patch }),
    setHighlights: (highlights) =>
      dispatch({ type: "setHighlights", highlights }),
    select: (ids) => dispatch({ type: "select", ids }),
    setPressed(ids) {
      checkMutation();
      const host = reduceState(current, { type: "setPressed", ids });
      const next = viewPresses.size
        ? reduceState(current, {
            type: "setPressed",
            ids: pressedIds(host.state.pressed),
          })
        : host;
      commit(next, () => {
        hostPressed = host.state.pressed;
      });
    },
    setHover: (id) =>
      dispatch({ type: "setHover", ...(id === undefined ? {} : { id }) }),
    setFocus: (id) =>
      dispatch({ type: "setFocus", ...(id === undefined ? {} : { id }) }),
    [viewInteraction]: {
      apply: applyViewInteraction,
      isNotifying: () => notifying,
    },
    exportScene(input = {}) {
      checkActive();
      const { includeInteractionState, includeHighlights } =
        exportOptions(input);
      let clean = current;
      if (!includeInteractionState) {
        clean = reduceState(clean, { type: "select", ids: [] });
        clean = reduceState(clean, { type: "setPressed", ids: [] });
        clean = reduceState(clean, { type: "setHover" });
        clean = reduceState(clean, { type: "setFocus" });
      }
      if (!includeHighlights)
        clean = reduceState(clean, { type: "setHighlights", highlights: [] });
      return compileScene(clean);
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
      viewPresses.clear();
      delete owners.focused;
      delete owners.hovered;
      const cleanups = [...disposal];
      disposal.clear();
      for (const cleanup of cleanups) cleanup();
    },
  };
  return keyboard;
}
