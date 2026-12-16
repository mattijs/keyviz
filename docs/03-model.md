# 03 — Canonical model and native format v1 (draft)

## Separate documents

- **LayoutDocument**: physical geometry and available physical configurations.
- **KeymapDocument**: logical assignments keyed by explicit address; independent
  of positions and theme. Geometry-only imports may carry default legends.
- **ViewState**: chosen named physical layout/options, layer, selection and
  transient state; not part of persisted geometry.
- **Theme**: visual tokens; independent from hardware geometry.
- **Scene**: compiled, display-oriented derived data; not a public save format.

The canonical schema uses keyboard units (u), not display pixels, with a
versioned JSON representation. A physical pitch of 19.05 mm is common but not
universal; optional `pitchMm` is metadata, never assumed for precision CAD.

## Proposed types

```ts
type Id = string;
type Point = { x: number; y: number };
type Rect = { x: number; y: number; w: number; h: number };

type Shape =
  | { type: 'rect'; w: number; h: number }
  | { type: 'circle'; radius: number; center: Point }
  | { type: 'rect-union'; rects: Rect[] }
  | { type: 'polygon'; points: Point[] };

type Pose = { x: number; y: number; angle?: number; pivot?: Point };
// pivot is in unrotated BOARD coordinates, not relative to the element.

type MatrixAddress = { kind: 'matrix'; row: number; col: number };
type EncoderAddress = { kind: 'encoder'; index: number };
type PositionAddress = { kind: 'position'; index: number; layout: Id };
type Address = MatrixAddress | EncoderAddress | PositionAddress;

type Anchor = 'top-left' | 'top-center' | 'top-right'
  | 'center-left' | 'center' | 'center-right'
  | 'bottom-left' | 'bottom-center' | 'bottom-right'
  | 'front-left' | 'front-center' | 'front-right';

type Legend = { text: string; anchor: Anchor; size?: number; color?: string };
interface Element {
  id: Id;
  kind: 'key' | 'encoder' | 'decal' | 'blocker';
  pose: Pose;
  shape: Shape;
  address?: MatrixAddress | PositionAddress; // key or encoder push
  encoder?: EncoderAddress;                 // turn address, separate from push
  legends?: Legend[];
  appearance?: { role?: string; fill?: string; nub?: boolean;
                stepped?: boolean; ghost?: boolean };
  group?: Id;                          // grouping only, no implicit transform
  when?: Record<Id, Id>;                // AND conditions on option choices
  source?: { path?: string; index?: number; rawId?: string };
}
interface PhysicalLayout {
  id: Id;
  name?: string;
  elements: Element[];
  options?: { id: Id; label: string; default: Id;
              choices: { id: Id; label: string }[] }[];
}
interface LayoutDocument {
  schemaVersion: 1;
  id: Id;
  name: string;
  units: 'u';
  pitchMm?: number;
  defaultLayout: Id;
  layouts: PhysicalLayout[];
  meta?: { author?: string; source?: string; notes?: string };
}

type BindingTarget =
  | { kind: 'element'; layout: Id; id: Id }
  | Address;
type Binding = {
  target: BindingTarget;
  tap?: string;
  hold?: string;
  legends?: Legend[]; // override default/generated labels if provided
  raw?: string;       // opaque original code, not executable
  transparent?: boolean;
  disabled?: boolean;
  turn?: { ccw?: string; cw?: string }; // encoder targets
};
interface KeymapDocument {
  schemaVersion: 1;
  layoutId: Id;
  layers: { id: Id; name: string; bindings: Binding[] }[];
}
```

See [layout.json](examples/layout.json) and [keymap.json](examples/keymap.json)
for paired design examples. The example is a small synthetic geometry, not an
actual board definition.

## Invariants and validation

- All sizes and radius strictly positive; all coordinates and angles finite.
  Negative positions and pivots are legal; rotation can be normalized to
  [-180,180) without changing placement. Preserve source precision until export.
- All layout IDs, option IDs and choice IDs unique within their scope; element
  IDs unique within named layout. Element identity is the tuple (layout.id,
  element.id); don't conflate matrix addresses with element IDs.
- A rectangle union must be nonempty, contain positive finite rectangles and
  describe connected regions for an interactive key (edge contact accepted;
  disconnected regions allowed for decorative elements). A polygon must be
  simple (no self-intersection or holes in v1), at least 3 vertices, nonzero area.
- `when` refers only to declared option/choice pairs. Absent means always visible.
  Defaults must exist. Options are independent groups in v1; no implicit
  cascading, no boolean expressions. Apply all conditions before computing bounds.
- Matrix coordinates are zero-based nonnegative integers. Encoder indices and
  positional indices likewise. Duplicate matrix addresses among inactive
  alternatives are legitimate; duplicate addresses among active interactive
  elements are a warning for geometry viewing and fatal for unambiguous mapping
  unless an adapter provides an explicit, validated alias policy. Never silently
  bind by shape order if address resolution fails.
- Every imported element receives deterministic ID from source type, layout and
  source index or declared stable ID. Changing source order may change generated
  IDs; do not promise identity across arbitrary edits or variants. Preserve
  matrix and position references independently. Never generate random IDs.
- Decals/blockers are not active key switches and never participate in positional
  keymap indexing. Encoders may have no push address.
- Keymaps declare matching `layoutId`. Reject unknown targets and duplicate
  binding targets; if element and matrix targets both address same element in a
  layer, require explicit error instead of guessing priority.
- Missing bindings display physical legends or blank; transparent is a semantic
  marker, not a promise to simulate firmware layer resolution. No automatic
  inheritance from previous layers in v1 (future policy must be explicit).
- Source-provided CSS, HTML and SVG markup are not trusted. Colors accept a
  constrained safe syntax; legend text is literal Unicode. Source metadata is
  bounded and inert. Unknown source fields are not blindly spread into state.

Native parser accepts only current schema version; migration functions support
older explicitly recognized versions when introduced. Future major schema
versions produce a diagnostic, not best-effort reinterpretation. Use runtime
schema validation plus separate semantic checks, with JSON Pointer paths and
stable error codes. Publish a machine-readable JSON Schema generated or kept in
sync with TS contracts once M1 starts.

## Physical variants versus logical layers

Named layouts represent complete alternatives (e.g. QMK LAYOUT_ansi or
LAYOUT_iso). VIA/Vial options represent conditional elements within a named
layout. An active view chooses a named layout and one valid choice per option.
Bindings targeted by matrix can be shared across variants; element/position
targets must match the active named layout. Variant changes clear or intersect
selection with active IDs; never select a different key through index reuse.

Physical geometry may be imported without logical assignments. Conversely, a
saved keymap may require a separate board definition. Layout matching must be
explicit (known board identity and layout name or user selection), not guessed
from key count.
