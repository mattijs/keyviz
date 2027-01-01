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

[Compact authoring](05-adapters.md#compact-authoring) expands into this same
versioned layout. Persist the expanded document for reuse with keymaps.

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
  position?: PositionAddress;              // optional matrix-key positional alias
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
  have one simple exterior after merging, with no holes. Edge contact over
  positive length is valid. Corner-only contact and disconnected regions
  are invalid, including for decals. Represent separate islands as separate
  elements. A polygon must have at least three distinct vertices, nonzero
  area, no zero-length edges, self-intersection or holes. See
  [outline validation](04-geometry.md#outline-validation).
- `when` refers only to declared option/choice pairs. Absent means always visible.
  Defaults must exist. Options are independent groups in v1; no implicit
  cascading, no boolean expressions. Apply all conditions before computing bounds.
- Matrix coordinates are zero-based nonnegative integers. Encoder indices and
  positional indices likewise. Duplicate matrix addresses among inactive
  alternatives are legitimate; duplicate addresses among active interactive
  elements are a warning for geometry viewing and fatal for mapping
  when a binding requires that address. Never silently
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
stable error codes. The [layout](../src/model/schemas/v1/layout.schema.json)
and [keymap](../src/model/schemas/v1/keymap.schema.json) schemas share
[definitions](../src/model/schemas/v1/common.schema.json). Keep all three
files together when using them in editors. Per [ADR-0026](adr/0026-schema-generation.md),
`npm run generate:model` generates TypeScript and standalone validators from
these files locally. Tests, type checking and builds run generation first.
Schema validation alone cannot check topology or cross-document references.
The native reader checks [resource limits](11-testing.md#security-and-resource-limits)
and the version before structural validation. Only structurally valid documents
reach semantic checks. The first failing phase returns diagnostics without a
partial document. See [S03](research/s03-validation.md) for the diagnostic order case.

## Physical variants versus logical layers

Named layouts represent complete alternatives (e.g. QMK LAYOUT_ansi or
LAYOUT_iso). VIA/Vial options represent conditional elements within a named
layout. An active view chooses a named layout and one valid choice per option.
Bindings targeted by matrix can be shared across variants; element/position
targets must match the active named layout. Option changes intersect selection
with active IDs. Named layout changes clear all scoped IDs.

Physical geometry may be imported without logical assignments. Conversely, a
saved keymap may require a separate board definition. Layout matching must be
explicit (known board identity and layout name or user selection), not guessed
from key count.

## Layer transitions

Require at least one named layout with a valid default. Every option has
at least one choice. An empty element list is legal. IDs use exact,
case-sensitive string comparison. A supplied native keymap has at least one layer. IDs are nonempty unique
strings, including numeric-looking IDs like `"0"`. Preserve array order.
Names are labels and need not be unique. `layoutId` names LayoutDocument.id.
A position or element target's `layout` names PhysicalLayout.id. Neither is a
fixture case ID.

| Action | Result |
| --- | --- |
| Create without a map or replaceKeymap(null) | Empty layer list, absent state.layer, physical legends only |
| Create with a map | Use the supplied layer ID, otherwise the first declared layer |
| setLayer(id) | Validate exact ID, even during creation or configure. Missing ID or no map raises UNKNOWN_LAYER |
| nextLayer / previousLayer | Follow declaration order and wrap. No-op for zero or one layer |
| Replace with a valid map | Keep current layer ID if present, otherwise choose first. Refresh metadata even if ID survives |
| Change layer or map | Recompute bindings, labels and accessible names. Preserve physical choices, outlines, selected IDs and focus |
| Change option | Keep layer, intersect interaction state with active elements. Never migrate selection through a reused address |
| Change named layout | Apply new option defaults, retain the layer only if the attached map is compatible, clear scoped interaction state on success. Otherwise reject atomically. A caller can detach the map first |

## Binding resolution

1. Validate every layer against the document. Reject unknown targets across
   the entire document. An element or position must exist in its declared
   named layout. Matrix and encoder targets must exist somewhere in the
   document. Only keys and encoder bodies are addressable.
2. At attachment and named layout changes require all targets in the chosen
   named layout, considering every declared alternative. Reject a map qualified
   for a different layout. Index declared addresses once. Never enumerate the
   Cartesian product of independent options.
3. Within that layout distinguish *inactive* from *unknown*. A target found
   only in an inactive choice is dormant. Keep it in the keymap and re-evaluate
   on each choice change. An inactive element binding cannot bind another
   element sharing its address.
4. For each active configuration check every layer for ambiguous target
   matches and conflicting actions before committing. A referenced address
   matching several active elements is fatal. A duplicate unreferenced address
   warns. Duplicate identical targets in a layer are invalid even when dormant.
   Matrix, position and element bindings converging on the same active press
   are duplicates. Geometry-only viewing remains available.
5. A key or push-capable encoder takes one press assignment. An encoder target
   takes a turn object with at least one of cw/ccw. It can coexist with a
   press on the same body. Only an encoder target accepts turn, and it accepts
   no press fields. A turn-only body cannot receive a press binding. Keep
   turns in the inspector and accessible name. No automatic hardware action.
6. A position target resolves by explicit position address or a declared
   positional alias on a matrix-bearing element.
   Its layout must match its enclosing layout. QMK adapters set it to the
   original zero-based layout array index. Provenance alone confers no
   address. Preserve holes and never assign positions to decals or blockers.

A transparent or disabled binding has exactly one true flag and no tap,
hold, turn, raw or legends. It changes logical display only. See
[legend rules](06-scene.md#legend-precedence). An ordinary press binding
requires tap, hold, raw or explicit legends (including an empty list).

## Diagnostics

Use JSON Pointer paths into the original input. The root is the empty string.
Escape ~ and / as ~0 and ~1. Report source array order, then lexical field
order at a node. Point duplicate errors at the later entry. Messages can
change without changing stable code, severity and path. For commands use
the equivalent options object, e.g. `/layer` or `/appearance/colorMode`.

| Code | Meaning |
| --- | --- |
| INVALID_INPUT / UNSUPPORTED_VERSION / INPUT_LIMIT | Structural, version or resource check failed |
| AMBIGUOUS_FORMAT | Multiple adapters could accept the input. Choose a candidate by ID |
| UNSUPPORTED_QMK_FIELD / UNSUPPORTED_QMK_METADATA | Unsupported geometry/address field (error) or ignored board/envelope field (warning) |
| INVALID_SHAPE / DUPLICATE_ID | Invalid outline or repeated scoped identity |
| UNKNOWN_LAYOUT / UNKNOWN_OPTION / UNKNOWN_LAYER | Unknown named layout, option or choice, or layer ID |
| INCOMPATIBLE_KEYMAP / UNKNOWN_TARGET | Wrong document or selected layout, or undeclared target |
| DUPLICATE_BINDING / AMBIGUOUS_TARGET | Conflicting assignments or multiple active matches |
| DUPLICATE_ADDRESS / OVERLAP | Geometry warnings for shared addresses or positive-area intersections |
| INVALID_APPEARANCE / LOW_CONTRAST | Invalid appearance input or a contrast warning |
| INVALID_VIEWPORT | Invalid camera operation, bounds, dimensions or target set |
| INVALID_HIGHLIGHT | Invalid group, target, style reference or binding query |

See [expected examples](examples/expectations.json).
