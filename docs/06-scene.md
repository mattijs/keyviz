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
  overlays: readonly Overlay[];
  background: string | null;        // null => transparent
}
interface SceneElement {
  id: Id;
  kind: Element['kind'];
  address?: Element['address'];
  encoder?: Element['encoder'];
  outline: Outline;                 // resolved local primitive/contour
  transform: Affine;
  inverse: Affine;
  worldBounds: Bounds;
  interactive: boolean;
  legends: readonly ResolvedLegend[];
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
4. Match binding targets by element ID, matrix, encoder or qualified source
   order. Detect ambiguous targets. Resolve label content: binding explicit
   legends > generated tap/hold labels > element default legends. An explicit
   empty legend list means blank; unknown keycodes displayed literally.
5. Resolve theme defaults, element hints, per-key presentation override and
   interactive state style, in that order. Validate overrides.
6. Resolve semantic anchors (text, allowed line count, box, alignment, baseline,
   font size) in local coordinates and rotate with key by default.
7. Add optional overlay geometry, compute visual padding and final bounds.

`Outline` is rect/circle/polygon contour data, including composite union result;
`Paint` holds fill, stroke, width, text fill, opacity, corner radius and
optional cap-bevel descriptor. No raw CSS or SVG strings in untrusted inputs.
Paint width/radius in u; colors resolved before rendering so Canvas and SVG
don't need CSS variables to interpret themes. CSS custom properties can be
provided by the HTML backend as an intentional host styling interface, but
they must not change physical coordinates.

## Fonts and legend layout

Native anchors use a 3x3 top surface and 3 front slots; v1 front labels are
rendered in a distinct bottom band (document approximation in flat style).
Multiple labels in same slot: ordered lines, stable clipping and overflow
policy. Tap label center, hold bottom center unless explicitly overridden.
Scale font relative to u; define renderer-neutral align/baseline and text
bounding box. Use textContent/Canvas fillText, not innerHTML. No html parsing.
Support Unicode, linebreaks, unknown glyph fallback, bidi where possible.
Clip/ellipsis for long labels; provide full logical label via accessible name.
At first use common system fonts, browser may measure differently. Introduce
explicit font measurement service only if deterministic wrap/truncation cannot
be achieved otherwise. No promise of pixel-identical font rendering across
platforms. Export waits for selected local font readiness or uses fallback and
reports it. Do not bundle third-party fonts without rights.

## Theme model

A theme is an ordinary typed object:
- Background (null supported), palette (base/modifier/accent/encoder/decal),
  text color and contrast states.
- Key gap/inset, corner radius, stroke width, font family and size, legend
  padding, focus and selected colors.
- Optional bevel, shadow, nub, texture descriptor and per-role overrides.
- Overlay paint for heatmaps, combos, finger markers.

Start with 'flat' and 'keycap' plus dark/light palette variants. Flat is the
cross-backend reference style. Theme modes are not renderer names. Let all
three backends implement flat and meaningful keycap style where feasible.
Physical outline unaffected by theme; visual surface/inset separate from hit
region. Clamp extreme decorative sizes. No dependence on network-hosted images.

## Interaction and state

Controller owns ViewState plus layout, keymap and theme. It validates commands
and emits snapshots. Renderers can also draw a standalone Scene with no controller
and delegate events to the consumer. Use small observer/subscription API; an
action either updates once or returns diagnostic without partial mutation.
Coalesce successive mouse hover updates via requestAnimationFrame in view layer
if necessary (not core). A subscriber error must not corrupt state.

Events: activate, pointerenter/leave, focus/blur, press/release, optionally
encoder-turn request via accessible explicit controls, not wheel hijacking.
Event target = named layout + element ID + semantic address, plus board-space
coordinates when pointer driven. Modifiers optional; no live keymap keyboard
capture. Host decides click action; default viewer selection is opt-in.
Escape clears viewer selection (only while focused). Preserve native Tab and
Enter/Space; avoid stealing application shortcuts.

When variants change, intersect selection/pressed sets with visible IDs,
clear stale hover/focus, move DOM focus predictably if old key disappears.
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
