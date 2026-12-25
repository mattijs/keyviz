import { indexBindings, resolveBindings } from "./bindings.js";
import type { BindingIndex, ResolvedBindings } from "./bindings.js";
import { diagnostic, KeyvizError } from "./diagnostics.js";
import type { Diagnostic, Path, Result } from "./diagnostics.js";
import { deepFreeze } from "./immutable.js";
import type { DeepReadonly } from "./immutable.js";
import type {
  Binding,
  Element,
  EncoderTurn,
  KeymapDocument,
  LayoutDocument,
  Legend,
  PhysicalLayout,
} from "./types.js";
import { validateKeymap } from "./validate-keymap.js";
import { validateLayout } from "./validate-layout.js";

export { KeyvizError } from "./diagnostics.js";

type Layout = DeepReadonly<LayoutDocument>;
type Keymap = DeepReadonly<KeymapDocument>;
type Physical = DeepReadonly<PhysicalLayout>;
type Body = DeepReadonly<Element>;
type Press = DeepReadonly<Binding>;

export interface ViewState {
  readonly layout: string;
  readonly choices: Readonly<Record<string, string>>;
  readonly layer?: string;
  readonly selected: readonly string[];
  readonly pressed: readonly string[];
  readonly focused?: string;
  readonly hovered?: string;
}

export interface KeyboardOptions {
  layout: Layout;
  keymap?: Keymap;
  layer?: string;
}

export interface KeyboardState {
  readonly layout: Layout;
  readonly keymap?: Keymap;
  readonly state: ViewState;
}

export type Action =
  | { type: "setLayer"; layer: string }
  | { type: "nextLayer" | "previousLayer" }
  | { type: "replaceKeymap"; map: Keymap | null }
  | { type: "setLayout"; layout: string }
  | { type: "setChoice"; option: string; choice: string }
  | { type: "select" | "setPressed"; ids: readonly string[] }
  | { type: "setFocus" | "setHover"; id?: string };

export interface ResolvedViewElement {
  readonly id: string;
  readonly kind: Element["kind"];
  readonly interactive: boolean;
  readonly legends: readonly Readonly<Legend>[];
  readonly accessibleName: string;
  readonly press?: Press;
  readonly turn?: Readonly<EncoderTurn>;
  readonly selected: boolean;
  readonly pressed: boolean;
  readonly focused: boolean;
  readonly hovered: boolean;
}

export interface ResolvedView {
  readonly elements: readonly ResolvedViewElement[];
  readonly diagnostics: readonly Readonly<Diagnostic>[];
}

type Configuration = {
  index: BindingIndex;
  physical: Physical;
  elements: readonly Body[];
  interactiveIds: ReadonlySet<string>;
  bindings: ResolvedBindings;
  diagnostics: readonly Readonly<Diagnostic>[];
};

// Binding indices and maps are derived from owned immutable snapshots. Keep
// them internal so callers cannot mutate a Map hidden inside a frozen object.
const configurations = new WeakMap<KeyboardState, Configuration>();

function reject(code: string, path: Path, message: string): never {
  throw new KeyvizError([diagnostic(code, path, message)]);
}

function checked<T>(result: Result<T>): T {
  if (!result.ok) throw new KeyvizError(result.diagnostics);
  return result.value;
}

function namedLayout(layout: Layout, id: string): Physical {
  const physical = layout.layouts.find((item) => item.id === id);
  if (!physical)
    reject("UNKNOWN_LAYOUT", ["layout"], "Choose a declared layout.");
  return physical;
}

function checkChoice(physical: Physical, id: string, choice: string): void {
  if (typeof id !== "string")
    reject("INVALID_INPUT", ["option"], "Supply an option ID.");
  const option = physical.options?.find((item) => item.id === id);
  if (!option?.choices.some((item) => item.id === choice)) {
    reject(
      "UNKNOWN_OPTION",
      ["choices", id],
      "Choose a declared option and choice.",
    );
  }
}

function checkLayer(keymap: Keymap | undefined, id: string): void {
  if (!keymap?.layers.some((layer) => layer.id === id)) {
    reject("UNKNOWN_LAYER", ["layer"], "Choose a declared layer.");
  }
}

function initialView(physical: Physical, layer: string | undefined): ViewState {
  return {
    layout: physical.id,
    choices: Object.fromEntries(
      (physical.options ?? []).map((option) => [option.id, option.default]),
    ),
    selected: [],
    pressed: [],
    ...(layer === undefined ? {} : { layer }),
  };
}

function withLayer(state: ViewState, layer: string | undefined): ViewState {
  if (state.layer === layer) return state;
  const next = { ...state };
  if (layer === undefined) delete next.layer;
  else next.layer = layer;
  return next;
}

function configure(
  index: BindingIndex,
  physical: Physical,
  choices: ViewState["choices"],
  keymap: Keymap | undefined,
): Configuration {
  const elements = Object.freeze(
    physical.elements.filter(
      ({ when }) =>
        !when ||
        Object.entries(when).every(
          ([option, choice]) => choices[option] === choice,
        ),
    ),
  );
  const interactiveIds = new Set(
    elements
      .filter(({ kind }) => kind === "key" || kind === "encoder")
      .map(({ id }) => id),
  );
  const resolved = resolveBindings(index, physical.id, interactiveIds, keymap);
  return {
    index,
    physical,
    elements,
    interactiveIds,
    bindings: checked(resolved),
    diagnostics: deepFreeze(resolved.diagnostics),
  };
}

function snapshot(
  layout: Layout,
  keymap: Keymap | undefined,
  state: ViewState,
  configuration: Configuration,
): KeyboardState {
  const next = Object.freeze({
    layout,
    ...(keymap ? { keymap } : {}),
    state: deepFreeze(state),
  });
  configurations.set(next, configuration);
  return next;
}

function prepare(
  options: KeyboardOptions,
  restored?: ViewState,
): KeyboardState {
  const layout = deepFreeze(checked(validateLayout(options.layout)));
  const index = indexBindings(layout);
  const keymap =
    options.keymap === undefined
      ? undefined
      : deepFreeze(checked(validateKeymap(options.keymap, layout, {}, index)));
  const layer = restored ? restored.layer : options.layer;
  if (layer !== undefined) checkLayer(keymap, layer);
  const physical = namedLayout(
    layout,
    restored ? restored.layout : layout.defaultLayout,
  );
  let state = initialView(physical, layer ?? keymap?.layers[0]?.id);
  if (restored) {
    if (
      !restored.choices ||
      typeof restored.choices !== "object" ||
      Array.isArray(restored.choices)
    ) {
      reject(
        "INVALID_INPUT",
        ["state", "choices"],
        "Supply an object of option choices.",
      );
    }
    const choices = Object.entries(restored.choices);
    for (const [option, choice] of choices)
      checkChoice(physical, option, choice);
    state = {
      ...state,
      choices: Object.fromEntries([
        ...Object.entries(state.choices),
        ...choices,
      ]),
    };
  }
  const configuration = configure(index, physical, state.choices, keymap);
  if (restored) {
    const { hovered, focused } = restored;
    if (hovered !== undefined)
      checkId(hovered, ["state", "hovered"], configuration);
    if (focused !== undefined)
      checkId(focused, ["state", "focused"], configuration);
    state = {
      ...state,
      selected: [
        ...checkIds(restored.selected, ["state", "selected"], configuration),
      ],
      pressed: [
        ...checkIds(restored.pressed, ["state", "pressed"], configuration),
      ],
      ...(hovered === undefined ? {} : { hovered }),
      ...(focused === undefined ? {} : { focused }),
    };
  }
  return snapshot(layout, keymap, state, configuration);
}

export function createState(options: KeyboardOptions): KeyboardState {
  if (!options || typeof options !== "object")
    reject("INVALID_INPUT", [], "Supply keyboard options.");
  return prepare(options);
}

export function defaultViewState(layout: Layout, keymap?: Keymap): ViewState {
  return createState({ layout, ...(keymap === undefined ? {} : { keymap }) })
    .state;
}

function own(current: KeyboardState): KeyboardState {
  if (configurations.has(current)) return current;
  if (
    !current?.state ||
    typeof current.state !== "object" ||
    Array.isArray(current.state)
  ) {
    reject("INVALID_INPUT", ["state"], "Supply a view state object.");
  }
  return prepare(current, current.state);
}

function keepActive(state: ViewState, active: ReadonlySet<string>): ViewState {
  const selected = state.selected.filter((id) => active.has(id));
  const pressed = state.pressed.filter((id) => active.has(id));
  const next = {
    ...state,
    selected:
      selected.length === state.selected.length ? state.selected : selected,
    pressed: pressed.length === state.pressed.length ? state.pressed : pressed,
  };
  if (next.hovered !== undefined && !active.has(next.hovered))
    delete next.hovered;
  if (next.focused !== undefined && !active.has(next.focused))
    delete next.focused;
  return next;
}

function sameData(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (
    a === null ||
    b === null ||
    typeof a !== "object" ||
    typeof b !== "object" ||
    Array.isArray(a) !== Array.isArray(b)
  )
    return false;
  const keys = Object.keys(a);
  const left = a as Record<string, unknown>;
  const right = b as Record<string, unknown>;
  return (
    keys.length === Object.keys(b).length &&
    keys.every(
      (key) => Object.hasOwn(right, key) && sameData(left[key], right[key]),
    )
  );
}

function checkId(id: string, path: Path, configuration: Configuration): void {
  if (!configuration.interactiveIds.has(id)) {
    reject("UNKNOWN_TARGET", path, "Choose an active key or encoder.");
  }
}

function checkIds(
  ids: readonly string[],
  path: Path,
  configuration: Configuration,
): Set<string> {
  if (!Array.isArray(ids))
    reject("INVALID_INPUT", path, "Supply an array of element IDs.");
  const found = new Set<string>();
  for (const [index, id] of ids.entries()) {
    checkId(id, [...path, index], configuration);
    found.add(id);
  }
  return found;
}

export function reduceState(
  input: KeyboardState,
  action: Action,
): KeyboardState {
  const current = own(input);
  const configuration = configurations.get(current)!;
  const { layout, keymap, state } = current;
  if (!action || typeof action !== "object")
    reject("INVALID_INPUT", [], "Supply an action object.");
  function update(next: ViewState): KeyboardState {
    return next === state
      ? current
      : snapshot(layout, keymap, next, configuration);
  }

  switch (action.type) {
    case "setLayer":
      checkLayer(keymap, action.layer);
      return update(withLayer(state, action.layer));
    case "nextLayer":
    case "previousLayer": {
      const layers = keymap?.layers ?? [];
      if (layers.length < 2) return current;
      const position = layers.findIndex(({ id }) => id === state.layer);
      const step = action.type === "nextLayer" ? 1 : -1;
      return update(
        withLayer(
          state,
          layers[(position + step + layers.length) % layers.length]!.id,
        ),
      );
    }
    case "replaceKeymap": {
      if (action.map === undefined)
        reject("INVALID_INPUT", ["map"], "Supply a keymap or null.");
      if (
        action.map === keymap ||
        (action.map === null && keymap === undefined)
      )
        return current;
      const replacement =
        action.map === null
          ? undefined
          : deepFreeze(
              checked(
                validateKeymap(action.map, layout, {}, configuration.index),
              ),
            );
      if (sameData(keymap, replacement)) return current;
      const layer = replacement?.layers.some(({ id }) => id === state.layer)
        ? state.layer
        : replacement?.layers[0]?.id;
      const next = configure(
        configuration.index,
        configuration.physical,
        state.choices,
        replacement,
      );
      return snapshot(layout, replacement, withLayer(state, layer), next);
    }
    case "setLayout": {
      if (action.layout === state.layout) return current;
      const physical = namedLayout(layout, action.layout);
      const next = initialView(physical, state.layer);
      return snapshot(
        layout,
        keymap,
        next,
        configure(configuration.index, physical, next.choices, keymap),
      );
    }
    case "setChoice": {
      checkChoice(configuration.physical, action.option, action.choice);
      if (state.choices[action.option] === action.choice) return current;
      const choices = { ...state.choices, [action.option]: action.choice };
      const next = configure(
        configuration.index,
        configuration.physical,
        choices,
        keymap,
      );
      return snapshot(
        layout,
        keymap,
        keepActive({ ...state, choices }, next.interactiveIds),
        next,
      );
    }
    case "select":
    case "setPressed": {
      const ids = checkIds(action.ids, ["ids"], configuration);
      const field = action.type === "select" ? "selected" : "pressed";
      if (
        ids.size === state[field].length &&
        state[field].every((id) => ids.has(id))
      )
        return current;
      return update({ ...state, [field]: [...ids] });
    }
    case "setFocus":
    case "setHover": {
      const field = action.type === "setFocus" ? "focused" : "hovered";
      if (state[field] === action.id) return current;
      const next = { ...state };
      if (action.id === undefined) delete next[field];
      else {
        checkId(action.id, ["id"], configuration);
        next[field] = action.id;
      }
      return update(next);
    }
    default:
      return reject("INVALID_INPUT", ["type"], "Use a supported action type.");
  }
}

function legendsFor(
  body: Body,
  press: Press | undefined,
): readonly Readonly<Legend>[] {
  if (!press) return body.legends ?? [];
  if (press.legends) return press.legends;
  if (press.disabled) return [];
  if (press.transparent) return [{ text: "▽", anchor: "center" }];
  const legends: Legend[] = [];
  if (press.tap !== undefined)
    legends.push({ text: press.tap, anchor: "center" });
  if (press.hold !== undefined)
    legends.push({ text: press.hold, anchor: "bottom-center" });
  if (!legends.length && press.raw !== undefined)
    legends.push({ text: press.raw, anchor: "center" });
  return legends;
}

function hasText(text: string | undefined): text is string {
  return text !== undefined && text.trim().length > 0;
}

function accessibleName(
  body: Body,
  legends: readonly Readonly<Legend>[],
  press?: Press,
  turn?: Readonly<EncoderTurn>,
): string {
  let parts = legends.map(({ text }) => text).filter(hasText);
  if (press?.disabled) parts = ["Disabled"];
  else if (press?.transparent) parts = ["Transparent"];
  else if (!parts.length) {
    parts = [press?.tap, press?.hold].filter(hasText);
    if (!parts.length && hasText(press?.raw)) parts = [press.raw];
    if (!parts.length) parts = [`${body.kind} ${body.id}`];
  }
  if (turn?.cw !== undefined) parts.push(`Clockwise: ${turn.cw}`);
  if (turn?.ccw !== undefined) parts.push(`Counterclockwise: ${turn.ccw}`);
  return parts.join(", ");
}

export function resolveView(input: KeyboardState): ResolvedView {
  return resolveActiveView(input).view;
}

/** Use the same validated bodies and bindings for inspection and scene compilation. */
export function resolveActiveView(input: KeyboardState): {
  readonly layout: Layout;
  readonly id: string;
  readonly physical: Physical;
  readonly bodies: readonly Body[];
  readonly view: ResolvedView;
} {
  const current = own(input);
  const { state } = current;
  const configuration = configurations.get(current)!;
  const bindings =
    state.layer === undefined
      ? undefined
      : configuration.bindings.get(state.layer);
  const selected = new Set(state.selected);
  const pressed = new Set(state.pressed);
  const elements = configuration.elements.map((body) => {
    const { id, kind } = body;
    const binding = bindings?.get(id);
    const press = binding?.press;
    const turn = binding?.turn?.turn;
    const legends = legendsFor(body, press);
    return {
      id,
      kind,
      legends,
      interactive: configuration.interactiveIds.has(id),
      accessibleName: accessibleName(body, legends, press, turn),
      selected: selected.has(id),
      pressed: pressed.has(id),
      focused: state.focused === id,
      hovered: state.hovered === id,
      ...(press ? { press } : {}),
      ...(turn ? { turn } : {}),
    };
  });
  return {
    layout: current.layout,
    id: state.layout,
    physical: configuration.physical,
    bodies: configuration.elements,
    view: deepFreeze({ elements, diagnostics: configuration.diagnostics }),
  };
}
