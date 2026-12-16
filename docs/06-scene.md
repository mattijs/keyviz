# 06 — Shared scene, layers, theme and state

## Scene creation

The renderer-facing scene is an immutable derived snapshot with no firmware
format references or DOM. Compile from validated LayoutDocument, one physical
selection, optional keymap and layer, resolved theme and view state. Geometric
operations are shared; renderer-specific decorative effects are allowed.

```ts
interface ViewState {
  layout: Id;                       // named physical layout
  choices: Record<Id, Id>;          // option -> choice
  layer?: Id;
  selected: readonly Id[];          // scoped to active named layout
  pressed: readonly Id[];
  hovered?: Id;
  focused?: Id;
}
interface Scene {
  layout: Id;
  bounds: Bounds;                   // padded world-space bounds (u)
  contentBounds: Bounds | null;     // physical shapes only
  elements: readonly SceneElement[];// deterministic draw order
  diagnostics: readonly Diagnostic[];
  overlays: readonly never[];        // reserved, empty in 0.1
  background: string | null;        // null => transparent
}
interface SceneElement {
  id: Id;
  kind: Element['kind'];
  address?: Element['address'];
  position?: PositionAddress;
  encoder?: Element['encoder'];
  outline: Outline;                 // resolved local primitive/contour
  transform: Affine;
  inverse: Affine;
  worldBounds: Bounds;
  interactive: boolean;
  legends: readonly ResolvedLegend[];
  actions?: { tap?: string; hold?: string; raw?: string;
              transparent?: boolean; disabled?: boolean;
              turn?: { cw?: string; ccw?: string } }; // resolved inspector data
  paint: Paint;
  accessibleName: string;
  selected: boolean;
  pressed: boolean;
  focused: boolean;
  hovered: boolean;
}
```

Compile steps:
1. Resolve declared named layout and choices (required defaults).
2. Filter inactive elements before geometry or binding resolution.
3. Transform local outlines into a common world coordinate system.
4. Resolve the active layer using the [binding rules](03-model.md#binding-resolution)
   and legend precedence below. Resolve push and turns separately.
5. Apply the [appearance pipeline](16-theming.md#pure-resolution) once.
6. Resolve semantic anchors (text, allowed line count, box, alignment, baseline,
   font size) in local coordinates and rotate with key by default.
7. Add visual padding and compute final bounds. Reserve overlays for later.

## Drawing data

```ts
type Affine = readonly [number, number, number, number, number, number];
type Bounds = { minX: number; minY: number; maxX: number; maxY: number };
type Outline = Exclude<Shape, { type: 'rect-union' }>; // merged unions become polygons
interface Paint {
  fill: Color; stroke: Color; text: Color; strokeWidth: number;
  radius: number; inset: number; bevel: number;
  focus: Color; selected: Color;
}
interface ResolvedLegend {
  text: string; anchor: Anchor; box: Rect; color: Color;
  align: 'left' | 'center' | 'right'; baseline: 'middle';
  fontSize: number; maxLines: number;
}
```

All dimensions are in u. A view receives resolved colors and local boxes.
The outline is the physical pick region. Effects and legends use a separate
visual face clipped to it. No backend consults firmware data or host CSS to
compute bounds or role colors.

## Legend precedence

1. Explicit binding legends win, including [] for a deliberately blank face.
2. Disabled shows a blank face with an accessible "Disabled" description.
   Transparent shows ▽ and "Transparent" without falling through to another layer.
3. Otherwise display tap at center and hold at bottom-center when supplied.
   If neither exists, display a raw-only token literally at center.
4. Absent push binding uses physical legends or a blank face. Preserve the
   knob's physical legend when only turns are bound. Append named clockwise
   and counterclockwise actions to the accessible description.
5. Supply full untruncated text as the accessible name. If visual labels
   are intentionally empty use logical action text when available, then a
   kind and stable ID fallback. Never manufacture a visible keycode.

## Fonts and legend layout

Native anchors use a 3x3 top surface and 3 front slots; v1 front labels are
rendered in a distinct bottom band (document approximation in flat style).
Allocate a bottom band of 20% of the padded legend region only when a front
legend exists. Split that band into equal thirds. For top legends align
each anchor to its row and column in the remaining region. A lone center
label may use the whole top region. With several occupied top anchors use
a 3×3 grid. Within a slot use input order, split literal newlines, and show
at most two lines centered vertically with 1.2× font-size spacing. Align
left, center or right by column. Clip overflow to the box and face.
For a rect-union use the first rectangle for the legend region. For circles
use an inscribed square. For simple polygons clip the bounding-box grid
to the contour. Test thin concavities explicitly. Use textContent or
Canvas fillText. Keep Unicode and full names even when clipping.
At first use common system fonts, browser may measure differently. Introduce
explicit font measurement service only if deterministic wrap/truncation cannot
be achieved otherwise. No promise of pixel-identical font rendering across
platforms. Export waits for selected local font readiness or uses fallback and
reports it. Do not bundle third-party fonts without rights.

## Appearance

[Theming](16-theming.md) owns the token grammar, reference values, visual
checks and system preference policy. A scene contains only the resolved
background, paint, legends and state. Never read browser settings during
pure compilation.

## Interaction and state

Controller owns ViewState plus layout, keymap and theme. It validates commands
and emits snapshots. Renderers can also draw a standalone Scene with no controller
and delegate events to the consumer. Use small observer/subscription API; an
action commits once or throws a typed error without partial mutation.
Coalesce successive mouse hover updates via requestAnimationFrame in view layer
if necessary (not core). A subscriber error must not corrupt state.

Events include activate, enter/leave, focus/blur and press/release.
Host-owned accessible turn controls can use the separate encoder address.
Event target = named layout + element ID + semantic address, plus board-space
coordinates when pointer driven. Modifiers optional; no live keymap keyboard
capture. Host decides click action; default viewer selection is opt-in.
Escape clears viewer selection (only while focused). Preserve native Tab and
Enter/Space; avoid stealing application shortcuts.

When variants change, intersect selection/pressed sets with visible IDs,
clear stale hover/focus, move focus only in the owning
view if the old key disappears. Prefer the next surviving element in prior
source order, then the previous one, then the labeled container. A mirrored
focus indicator never calls focus() on another view. Layer and appearance
changes preserve keyed nodes and focus. Track presses by view and pointer
or keyboard token. Removing one press owner leaves the others active.
When layout changes, clear scoped IDs; no accidental rebind by index.
Clear pressed state on pointercancel, blur/dispose (using per-view tracking to
avoid releasing a press initiated elsewhere). Renderer synchronization must not
create click->state->render->click feedback loops.

## Overlays and future visualization

Start with key state and semantic color overrides; a heatmap is a scalar value
per ID with calibrated palette, not a new renderer. Later combo links span
world-space anchor points, layers can be placed as multiple separate scenes,
and finger/effort annotations can use declarative overlay primitives.
An overlay must not affect picking, must declare bounds or explicit clipping,
and should include accessible textual information if it conveys meaning.
Layer fallback, firmware macros, combo semantics are future binding extensions,
not geometry features.
