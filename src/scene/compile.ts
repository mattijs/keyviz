import { resolveAppearance } from "../appearance/appearance.js";
import type { AppearanceInput } from "../appearance/appearance.js";
import { resolveHighlights } from "../appearance/highlights.js";
import type { Highlight } from "../appearance/highlights.js";
import { referenceMetrics } from "../appearance/theme.js";
import type { Color, Mode } from "../appearance/theme.js";
import type { Bounds } from "../geometry/bounds.js";
import { resolveGeometry } from "../geometry/resolve.js";
import type { GeometryElement } from "../geometry/resolve.js";
import type { BindingActions } from "../model/binding-query.js";
import type { Diagnostic } from "../model/diagnostics.js";
import { deepFreeze } from "../model/immutable.js";
import type { Element } from "../model/types.js";
import { resolveActiveView } from "../model/view-state.js";
import type {
  KeyboardState,
  ResolvedViewElement,
} from "../model/view-state.js";
import { resolveLegends } from "./legends.js";
import type { ResolvedLegend } from "./legends.js";
import {
  hasLowContrast,
  resolveHighlightMarker,
  resolvePaint,
} from "./paint.js";
import type { HighlightMarker, Paint } from "./paint.js";
import { highlightMatcher } from "./highlights.js";

export interface SceneInput extends KeyboardState {
  readonly appearance?: AppearanceInput;
  readonly systemMode?: Mode;
  readonly highlights?: readonly Highlight[];
}

export type SceneActions = BindingActions;

type FaceHints = Pick<
  NonNullable<Element["appearance"]>,
  "nub" | "stepped" | "ghost"
>;

export interface SceneElement extends GeometryElement {
  readonly kind: Element["kind"];
  readonly address?: Readonly<NonNullable<Element["address"]>>;
  readonly position?: Readonly<NonNullable<Element["position"]>>;
  readonly encoder?: Readonly<NonNullable<Element["encoder"]>>;
  readonly legends: readonly ResolvedLegend[];
  readonly actions?: SceneActions;
  readonly highlightIds: readonly string[];
  readonly highlightLabels: readonly string[];
  readonly highlightMarker?: HighlightMarker;
  readonly paint: Paint;
  readonly faceHints?: Readonly<FaceHints>;
  readonly accessibleName: string;
  readonly selected: boolean;
  readonly pressed: boolean;
  readonly focused: boolean;
  readonly hovered: boolean;
}

export interface Scene {
  readonly layout: string;
  readonly bounds: Bounds;
  readonly contentBounds: Bounds | null;
  readonly elements: readonly SceneElement[];
  readonly diagnostics: readonly Readonly<Diagnostic>[];
  readonly overlays: readonly never[];
  readonly background: Color | null;
}

const padding = 0.15;

function paddedBounds(bounds: Bounds | null): Bounds {
  if (!bounds) return { minX: 0, minY: 0, maxX: 1, maxY: 1 };
  return {
    minX: bounds.minX - padding,
    minY: bounds.minY - padding,
    maxX: bounds.maxX + padding,
    maxY: bounds.maxY + padding,
  };
}

function resolvedActions({
  press,
  turn,
}: ResolvedViewElement): SceneActions | undefined {
  const { tap, hold, raw, transparent, disabled } = press ?? {};
  if (
    tap === undefined &&
    hold === undefined &&
    raw === undefined &&
    transparent === undefined &&
    disabled === undefined &&
    turn === undefined
  )
    return undefined;
  return {
    ...(tap === undefined ? {} : { tap }),
    ...(hold === undefined ? {} : { hold }),
    ...(raw === undefined ? {} : { raw }),
    ...(transparent === undefined ? {} : { transparent }),
    ...(disabled === undefined ? {} : { disabled }),
    ...(turn === undefined ? {} : { turn }),
  };
}

export function compileScene(input: SceneInput): Scene {
  const { layout, id, physical, bodies, view } = resolveActiveView(input);
  const appearance = resolveAppearance(
    layout,
    input.appearance,
    input.systemMode,
  );
  const matchHighlights = highlightMatcher(
    resolveHighlights(input.highlights, physical, appearance.theme),
  );
  const geometry = resolveGeometry(bodies);
  const palette = appearance.theme[appearance.resolvedColorMode];
  const metrics = { ...referenceMetrics, ...appearance.theme.metrics };
  const overrides = new Map(
    appearance.overrides
      .filter(({ layout }) => layout === id)
      .map((override) => [override.id, override]),
  );
  const diagnostics = [...view.diagnostics, ...geometry.diagnostics];
  const elements = geometry.elements.map((element, index): SceneElement => {
    const body = bodies[index]!;
    const resolved = view.elements[index]!;
    const override = overrides.get(element.id);
    const actions = resolvedActions(resolved);
    const matches = element.interactive
      ? matchHighlights(element.id, actions)
      : [];
    const winner = matches.at(-1);
    const swatch = winner && palette.highlights[winner.style]!;
    const basePaint = resolvePaint(
      body,
      element.outline,
      palette,
      metrics,
      appearance.style,
      override,
    );
    const paint = swatch ? { ...basePaint, ...swatch } : basePaint;
    const highlightMarker =
      swatch &&
      resolveHighlightMarker(
        element.outline,
        swatch.stroke,
        metrics.strokeWidth,
      );
    const legends = resolveLegends(
      resolved.legends,
      body.shape,
      element.outline,
      paint,
      metrics,
      swatch?.text ?? override?.text,
    );
    if (
      legends.some(
        ({ text, color }) =>
          text.trim().length > 0 && hasLowContrast(color, paint.fill),
      )
    ) {
      diagnostics.push({
        code: "LOW_CONTRAST",
        severity: "warning",
        elementId: element.id,
        message: "Legend text has less than 4.5:1 contrast against its fill.",
      });
    }
    const { nub, stepped, ghost } = body.appearance ?? {};
    const faceHints = {
      ...(nub === undefined ? {} : { nub }),
      ...(stepped === undefined ? {} : { stepped }),
      ...(ghost === undefined ? {} : { ghost }),
    };
    return {
      ...element,
      kind: body.kind,
      ...(body.address === undefined ? {} : { address: body.address }),
      ...(body.position === undefined ? {} : { position: body.position }),
      ...(body.encoder === undefined ? {} : { encoder: body.encoder }),
      ...(actions === undefined ? {} : { actions }),
      ...(Object.keys(faceHints).length === 0 ? {} : { faceHints }),
      ...(highlightMarker === undefined ? {} : { highlightMarker }),
      legends,
      highlightIds: matches.map(({ id }) => id),
      highlightLabels: matches.map(({ label }) => label),
      paint,
      accessibleName: resolved.accessibleName,
      selected: resolved.selected,
      pressed: resolved.pressed,
      focused: resolved.focused,
      hovered: resolved.hovered,
    };
  });
  return deepFreeze({
    layout: id,
    bounds: paddedBounds(geometry.contentBounds),
    contentBounds: geometry.contentBounds,
    elements,
    diagnostics,
    overlays: [],
    background: palette.background,
  });
}
