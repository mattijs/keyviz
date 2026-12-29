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
  highlights: readonly Highlight[]; // ordered, initially empty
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
  highlightIds: readonly Id[]; // all matching groups in declaration order
  highlightLabels: readonly string[]; // same order, accessible descriptions
  highlightMarker?: { stroke: Color; inset: number; strokeWidth: number;
                      dash: readonly [number, number] };
  paint: Paint;
  faceHints?: { nub?: boolean; stepped?: boolean; ghost?: boolean };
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
5. Match highlights against resolved actions and physical IDs.
   Apply the [appearance pipeline](16-theming.md#pure-resolution) once.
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
  radius: number; inset: number;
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
Physical face hints carry the source nub, step and ghost flags into the scene
for styling. They do not affect the outline or whether an element is interactive.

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
approximated by a distinct bottom band on the flat face.
Allocate a bottom band of 20% of the padded legend region only when a front
legend exists. Split that band into equal thirds. For top legends align
each anchor to its row and column in the remaining region. A lone center
label may use the whole top region. With several occupied top anchors use
a 3×3 grid. Within a slot use input order, split literal newlines, and show
at most two lines centered vertically with 1.2× font-size spacing. Each
retained line receives its own box with `maxLines` set to 1. If the lines are
taller than the slot, divide the slot proportionally by font size and clip
overflow. Align left, center or right by column. Clip to the box and face.
For a rect-union use the first rectangle for the legend region. For circles
use an inscribed square within the inset face. For simple polygons clip the
bounding-box grid to the contour. Test thin concavities explicitly. Use textContent or
Canvas fillText. Keep Unicode and full names even when clipping.
The resolved font size is nominal. The mounted DOM renderers measure their
system font and can shrink a line at its existing anchor to fit its width.
The scene, line boxes, face clip and accessible text do not change. See
[DOM legend fitting](07-renderers.md#dom-legend-fitting). No promise of
pixel-identical font rendering across platforms. Export waits for selected
local font readiness or uses fallback and reports it. Do not bundle third-party
fonts without rights.

For the [walkthrough expectations](examples/expectations.json), the unit
square's inner origin is 0.035u inset plus 0.06u legend padding. Its remaining
width is 0.81u, giving 0.27u cells for Q and Ctrl. The ISO key's first rectangle
is 1.5u × 1u. Its flat contour has zero face inset, so subtracting 0.06u on
each edge leaves a 1.38u × 0.88u center box.

## Appearance

[Theming](16-theming.md) owns the token grammar, reference values, visual
checks and system preference policy. A scene contains only the resolved
background, paint, legends and state. Never read browser settings during
pure compilation.

## Highlights and binding queries

**R19 · M2–M3 and M6.** A highlight explains a key or group, such as a
shortcut. It never simulates input. Keep groups independent of selection,
focus, hover, presses and the physical layout. See [ADR-0022](adr/0022-highlights.md).

```ts
type BindingQuery =
  | { tap: string } | { hold: string } | { raw: string }
  | { cw: string } | { ccw: string }
  | { transparent: true } | { disabled: true };
type Highlight = { id: Id; style: Id; label: string } & (
  | { keys: readonly Id[]; query?: never }
  | { query: BindingQuery; keys?: never }
);
declare function findKeysByBinding(scene: Scene, query: BindingQuery): readonly Id[];
```

```ts
import { findKeysByBinding } from 'keyviz/core';

// `view` is an Attachment from attach(), or a mounted Viewer.
view.setHighlights([
  { id: 'pair', label: 'Example chord', keys: ['k1', 'k2'], style: 'shortcut' },
  { id: 'return', label: 'Enter binding', query: { tap: 'Enter' }, style: 'secondary' }
]);
const ids = findKeysByBinding(keyboard.getSnapshot().scene, { hold: 'Ctrl' });
```

1. Validate exactly one query field. Match literal, case-sensitive equality
   against active resolved actions, including turn directions. Ignore printed
   legends, physical labels, missing bindings and inactive positions. Return
   all matching IDs once in scene order, or `[]`. No firmware interpretation,
   fuzzy matching or automatic transparent fallback. A query sees the whole
   scene regardless of a particular viewport.
2. `setHighlights` replaces the ordered list. Pass `[]` to clear. Require
   unique nonempty group IDs, accessible plain-text labels and an existing
   style in both palettes. Explicit groups need at least one key or encoder
   ID declared in the named layout. Deduplicate IDs. Keep inactive members
   dormant across variant changes. Physical groups survive layer and map
   changes. Re-evaluate queries on layer, map or physical changes. Clear
   physical groups on named layout changes and re-evaluate query groups.
3. Compute membership after binding resolution using the same predicate as
   the public helper. The last matching group wins paint. Retain all matching
   IDs and expose all labels as accessible descriptions alongside the key
   name. Add an inset dashed outline for membership, distinct from focus
   and selection. Provide a host text legend when explaining multiple groups.
   The marker uses the winning stroke color and falls back to the 0.02u
   reference width if the base stroke is disabled. Cap the marker width
   at one quarter of the narrowest outline dimension and clip it to the
   outline. Its inset equals its width, with dash and gap lengths of three
   and two widths respectively.
   Hidden members never cause a visible group to lose its styling.
   To dim unrelated keys, a host can supply low-emphasis fill and text
   overrides for the board and let highlights win. Keep readable contrast,
   preserve the original override list for restoration and update both
   fields together via `configure`.
4. Unknown IDs, empty groups, duplicate group IDs, malformed queries and
   missing styles reject atomically. Use `INVALID_HIGHLIGHT` with a path
   to the group or query. Before a shared theme update removes a custom style,
   clear or replace groups using it on each affected view. Pure hosts can
   replace theme and groups together in one `configure` action. Never mutate
   the base swatches.
5. Compile a pure scene [with highlights](08-api.md#export-convenience)
   independently of selection. Managed export does not inherit any view's groups. Group paint and the marker stay inside each outline. No
   geometry, picking or bounds changes. Lines between keys and behavioral
   combo recognition remain optional extensions.

## Interaction and state

A host can own [immutable single-view state](08-api.md#host-owned-state) and
compile a standalone scene. A managed controller instead shares only
configuration and selection. Each attached view composes its own hover,
pressed IDs and ordered highlights, and draws a focus ring only for the
actual focused DOM key. Local changes do not publish a shared snapshot. A
shared change validates all affected view scenes before any commit.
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
clear stale hover/focus, and move focus only in the owning
view if the old key disappears. Use the same rule when the camera clips or
filters out a key: prefer the next visible element in prior source order,
then the previous one, then the labeled container in a nonzero host.
Partially visible keys keep focus and their input owners. Sibling
views do not draw a focus ring for that key. Layer and appearance changes
preserve keyed nodes and focus. Track presses by view and pointer
or keyboard token. Removing one press owner leaves the others active.
When layout changes, clear scoped IDs; no accidental rebind by index.
Clear pressed state on pointercancel, blur/dispose (using per-view tracking to
avoid releasing a press initiated elsewhere). Renderer synchronization must not
create click->state->render->click feedback loops.

## Overlays and future visualization

Key highlights use resolved paint from M2. A future heatmap can map a scalar
per ID through a calibrated palette. Later combo links span
world-space anchor points, layers can be placed as multiple separate scenes,
and finger/effort annotations can use declarative overlay primitives.
An overlay must not affect picking, must declare bounds or explicit clipping,
and should include accessible textual information if it conveys meaning.
Layer fallback, firmware macros, combo semantics are future binding extensions,
not geometry features.
