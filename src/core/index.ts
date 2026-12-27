export { KeyvizError } from "../model/diagnostics.js";
export type { Diagnostic, Result, Severity } from "../model/diagnostics.js";
export type { DeepReadonly } from "../model/immutable.js";
export type * from "../model/types.js";
export { resolveView } from "../model/view-state.js";
export type { ResolvedView, ResolvedViewElement } from "../model/view-state.js";
export {
  createState,
  defaultViewState,
  reduceState,
} from "../state/keyboard.js";
export type {
  Action,
  KeyboardOptions,
  KeyboardState,
  Patch,
  ViewState,
} from "../state/keyboard.js";
export { compileScene } from "../scene/compile.js";
export type {
  Scene,
  SceneActions,
  SceneElement,
  SceneInput,
} from "../scene/compile.js";
export { findKeysByBinding } from "../scene/highlights.js";
export type { BindingQuery } from "../model/binding-query.js";
export type { Highlight } from "../appearance/highlights.js";
export { themes } from "../appearance/theme.js";
export type {
  Color,
  ColorMode,
  HighlightSwatch,
  Metrics,
  Mode,
  Palette,
  Role,
  Swatch,
  Theme,
} from "../appearance/theme.js";
export type {
  Appearance,
  AppearanceInput,
  AppearanceSnapshot,
  KeyOverride,
} from "../appearance/appearance.js";
export type { ResolvedLegend } from "../scene/legends.js";
export type { HighlightMarker, Paint } from "../scene/paint.js";
