# 05 — Input format adapters

The [M1 guide](m1.md) describes native and compact APIs. The [M4 guide](m4.md)
covers the resolved QMK adapter. VIA, Vial and other external adapters below
are planned for later milestones.

## Adapter contract

```ts
type Severity = 'warning' | 'error';
interface Diagnostic {
  code: string;
  severity: Severity;
  message: string;
  path?: string;     // JSON Pointer, or documented source location
  elementId?: string;
}
type Result<T> =
  | { ok: true; value: T; diagnostics: Diagnostic[] }
  | { ok: false; diagnostics: Diagnostic[] };
interface LayoutAdapter {
  id: string;
  detect(input: unknown): 'match' | 'possible' | 'no';
  parse(input: unknown, options?: AdapterOptions): Result<LayoutDocument>;
}
interface AdapterOptions {
  sourceName?: string;
  layoutId?: string; // override document identity, not selected variant
  defaultLayout?: string; // explicit QMK name or known alias
  limits?: Partial<ValidationLimits>;
}
```

Adapters receive decoded data. Use the explicit compact helper for shorthand;
it is not a format in the layout registry.

Adapters construct native model then pass through one core validator. They
must not create DOM, perform network requests, mutate input, execute code, infer
key labels from physical coordinates, or silently drop semantically important
fields. Unknown decorative details are warnings, unsupported physical details
prevent a misleading result. Keep diagnostics ordered and paths reproducible.
Partial imports are explicit opt-in in a later release; no fatal result mounts.

## Registry and format selection

**M4 · P4.3.** From `keyviz/adapters`, use `parseLayout(input, options?)`
with strict JSON text or plain JSON data. The default registry and
`createRegistry()` contain only `nativeAdapter`. Import QMK independently
and opt in using an ordered registry; importing the QMK subpath does not change
anything globally. Passing an adapter list replaces the default list.

```ts
import { createRegistry, nativeAdapter, parseLayout } from 'keyviz/adapters';
import { qmkAdapter } from 'keyviz/adapters/qmk';

const registry = createRegistry([nativeAdapter, qmkAdapter]);
const result = parseLayout(text, { registry, format: 'auto' });
// On ambiguity, ask the user to pick a result.candidates ID, then pass it
// as format. If the caller already knows the format, use 'native' or 'qmk'.
```

- Omit `format` or use `'auto'` to check the bounded, detached input using the
  registered detectors. One `match` or `possible` selects that adapter for
  validation. If more than one qualifies, return `AMBIGUOUS_FORMAT` at
  `/format` and `candidates` in registry order; `match` does not outrank
  `possible`. Do not run any parser or guess from the filename. This also
  applies to overlapping dialects such as future VIA and Vial adapters.
- An explicit ID bypasses detection, not validation. An unregistered ID
  returns `INVALID_INPUT` at `/format`. No detected format is an error,
  not a fallback to compact, standalone KLE or keymap decoding. Built-in
  layout imports reject bare KLE rows and saves, including QMK objects with
  both `layers` and `layouts`. Use a separate resolved physical definition.
- Successful parses return a native `LayoutDocument` with any import warnings.
  Failed parses have no `value`. Report the diagnostic codes, JSON Pointers
  and messages; format selection and adapter option errors point to the option.
  Adapter-specific diagnostics refer to the source. The registry also checks
  normalized output from non-native adapters; output-validation errors refer
  to that native document. Supplied limits apply to the source and to registry
  output validation, so a tight byte, depth or node limit can reject an expanded
  document even if the source fit. See [resource limits](11-testing.md#security-and-resource-limits).

## Priority and expected output

| Format | Input kind | Output | Release |
| --- | --- | --- | --- |
| Native | versioned object | strict validated model | M1 |
| Compact | explicit flat key list | expand to validated native document | M1 |
| QMK board | `layouts.*.layout[]` | named physical alternatives, matrix/positions | M4 |
| VIA v2/v3 definitions | matrix + layouts.keymap KLE | geometry, choices, matrix, encoders | M5 |
| Vial definition | similar KLE + Vial metadata | geometry, choices, matrix, encoders | M5 |
| Standalone KLE | nested rows, optional metadata | optional geometry and default legends | M8+ |
| QMK saved keymap | keyboard/layout/layers | requires resolved geometry | M8 |
| VIA saved keymap | matrix or layout-specific mapping | requires matching definition | M8 |
| Vial .vil | saved mapping with identity/config | requires matching definition and dialect | M8 |
| Bazecor Sonsei factory backup | numeric keymap custom slots + separate physical geometry | native fixtures first; dedicated binding adapter later | M8 |
| ZMK physical layouts | Devicetree key-attribute tuples | future parser or explicit JSON conversion | M8+ |
| Keymap Drawer YAML | physical layout/mapping/combos | later optional adapter | M8+ |
| Ergogen YAML/JSON, KiCad PCB | parametric geometry / footprints | offline conversion, not direct parsing initially | M8+ |

## Compact authoring

**M1f · P1.6 · R01** · [ADR-0027](adr/0027-compact-authoring.md).
Use `parseCompact(input: unknown): Result<LayoutDocument>` from
`keyviz/adapters/compact` for one hand-authored layout. Accept strict JSON
text or a plain JSON object. Preserve array order and exact IDs. Every
position is absolute in keyboard units. There is no cursor or inheritance.

```json
{
  "name": "My Keyboard",
  "keys": [
    { "id": "esc", "x": 0, "y": 0, "label": "Esc" },
    { "id": "q", "x": 1.5, "y": 1, "label": "Q" },
    { "id": "space", "x": 3, "y": 4, "w": 6.25 },
    { "id": "knob", "x": 14, "y": 0, "type": "encoder" }
  ]
}
```

| Input | Expansion into [native v1](03-model.md#proposed-types) |
| --- | --- |
| Required nonempty string `name`, optional nonempty string `id` | Preserve name. Use the explicit document ID when present, otherwise the exact name. Give saved keymap pairs a stable explicit ID so renaming the board preserves the association. |
| Required `keys` array, possibly empty | Set `schemaVersion: 1`, `units: "u"` and `defaultLayout: "main"`. Emit one layout with ID `main` and its ordered elements. |
| Required unique nonempty string `id` and finite numbers `x`, `y` per entry | Copy ID and set `pose` to those coordinates. Negative and fractional values are valid. |
| Omitted `type` or `"key"` | Emit kind `key` and a rectangle. Optional positive finite `w` and `h` each default to 1 only when absent. |
| `type: "encoder"` | Emit kind `encoder` with a 1u circular body, local center (0.5, 0.5), radius 0.5. Reject width or height. No implicit turn index or push address. |
| Optional string `label` | Emit one literal center legend, preserving an explicit empty string. Omit legends if absent. |

Reject unknown fields and types. Run [input limits](11-testing.md#security-and-resource-limits)
before expansion and validate the expanded document with the native pipeline.
Never mutate input. Return no partial document on failure. Map diagnostics
back to the [original pointers](03-model.md#diagnostics), including semantic
errors. Use native JSON for addresses, rotations, complex shapes, options,
multiple legends or layouts. Keep layers in a separate keymap. Persist the
expanded native document. No shorthand serializer is required.

## Embedded KLE rows

**M5 · P5.1 · R06** · VIA and Vial share an internal reader for
`layouts.keymap`. Validate the enclosing dialect, limits and row shapes
before decoding. Resolve offsets, row advances, dimension resets, rotations
and cluster origins. Translate secondary rectangles into local rect-unions.
Resolve label alignment before interpreting matrix, option and encoder slots.
Keep decals inert. Preserve original paths and warn about unsupported styling.
Reject unsupported physical properties that would misplace keys. Validate
the normalized result again. Never register bare rows as a supported format.

[S01](research/s01-kle.md) supplies rotation, slot and malformed cases.
At M5 evaluate the supported subset and parser packaging against
[ADR-0024](adr/0024-kle-parser.md) before selecting any dependency. Keep the
reader private to these adapters. Run packed-choice checks separately.

## Standalone KLE files

**Optional M8+** · Reopen only for a concrete Keyboard Layout Editor
workflow. Test secondary shapes, stepped keys, negative offsets, multiple
rotation clusters, flags, metadata and literal legends across all twelve
anchors. Resolve font and color inheritance against the editor, including
center alignment. Plain KLE labels carry text even when they resemble
matrix coordinates. Review raw editor syntax separately from strict files.

## QMK board definition

**M4 · P4.2 · R05.** Import `qmkAdapter` from `keyviz/adapters/qmk` and
call `qmkAdapter.parse(decoded, options)` on plain, decoded JSON. The adapter
does not decode text, fetch data or change the registry. It accepts a resolved
`info.json` or `keyboard.json` with a top-level `layouts` map, or the QMK v1
API envelope `{ "keyboards": { "vendor/board": { "layouts": … } } }` with
exactly one board and no top-level `layouts`. There is no recursive search or
automatic board selection. Extract one board from a bulk response first.
Resolve inherited/chained definitions with QMK tools before importing.

```json
{"layouts":{"LAYOUT_demo":{"layout":[
  {"x":0,"y":0,"matrix":[0,0],"label":"Esc"},
  {"x":2,"y":1,"w":1.5,"h":1,"r":90,"rx":1,"ry":1,"matrix":[0,1]}
]}}}
```

| Source | Normalization |
| --- | --- |
| Named layouts and nonempty `layout` arrays | Keep each declared name as a `PhysicalLayout.id`; preserve declaration order and the unsorted key order. An explicit `json_layout: false` marks unresolved QMK C-macro placeholder geometry and fails. Recognize `filename`, `c_macro` and `json_layout` as API metadata, not geometry. |
| `x`, `y`, `w`, `h` | Use finite absolute u coordinates and positive rectangular dimensions. `w` and `h` each default to 1u only when absent. |
| `r`, `rx`, `ry` | Rotation is stateless, in clockwise degrees on the x-right/y-down plane. A nonzero `r` requires both absolute board-space pivot coordinates. Omit all three for an unrotated key; `r: 0` is allowed with or without a complete pivot. Reject a partial pivot or a pivot without `r` rather than guessing or inheriting. |
| `matrix` | If present, require exactly two nonnegative safe integers `[row, column]`. Assign a matrix press address, `m<row>-<col>` ID and a separate `{ kind: "position", layout, index }` alias. Repeats within a layout receive distinct `-<index>` suffixes for **all** occurrences and `DUPLICATE_ADDRESS` warnings at the repeats. Geometry is usable; a matrix binding matching multiple active keys fails. Repeats across different named layouts are allowed. |
| No `matrix` | Assign `p<index>` and a position press address scoped to the canonical layout name. `index` is the zero-based source array index. |
| `label` | Emit a single literal center legend, including an explicitly empty string. Do not infer text, keycodes or bindings. `hand` is recognized QMK metadata and does not move or label the key. |
| Provenance and document identity | Each key stores `source.path` as the original JSON Pointer (including any API wrapper), and `source.index`. Document ID uses `layoutId`, the wrapper board key, `keyboard_folder`, `keyboard_name`, then `qmk` in that order. Display name uses `keyboard_name`, wrapper board key, `keyboard_folder`, `sourceName`, then `QMK keyboard`; a supplied `sourceName` is also copied to `meta.source`. Supply a stable explicit `layoutId` when the fallback is not unique enough for associated keymaps. |
| `defaultLayout` option and `layout_aliases` | Resolve a requested exact name or a direct alias to its canonical name. Reject unknown names, shadowing aliases and targets that are missing or are only aliases. Without a request, use a sole layout automatically, or use the first declared layout with a `DEFAULT_LAYOUT` warning naming it. That is not a claim about the owner's configuration. |

The adapter enforces [input and native resource limits](11-testing.md#security-and-resource-limits),
returns source pointers (or an options pointer such as `/defaultLayout`) and
returns no partial document. An unsupported per-key field (including an
explicit `encoder` index) or layout-level field can change physical or address
semantics, so it fails with `UNSUPPORTED_QMK_FIELD`. Board-level firmware
metadata is not used to infer geometry: no turn addresses, knob shapes, ISO
lip, blockers or display outlines are added. Each ignored board or API envelope
field produces an `UNSUPPORTED_QMK_METADATA` warning at its source path, within
the diagnostic cap. The known API timestamp (`last_updated`) is recognized and
ignored without a warning. Board-level `encoder` metadata warns with guidance
for using a native encoder element instead. An own `layers` field on the root
or wrapped board fails with `INVALID_INPUT` at that field, even when the
record also has valid `layouts` and the adapter is called directly.

`qmkAdapter.detect(decoded)` is a shallow structural hint, not validation.
It returns `match` for a named layout object containing a `layout` array in
a supported shape, `possible` for recognizable QMK markers or an unresolved
QMK-shaped board/envelope, and `no` for unrelated shapes, such as native layout
arrays, VIA `layouts.keymap` rows, bare KLE and logical QMK saves. It does not
read accessors to detect a format. Always handle a failed `parse` result.

References: [QMK info.json](https://docs.qmk.fm/reference_info_json),
[QMK API](https://github.com/qmk/qmk_api/blob/master/docs/keyboard_api.md),
[pinned QMK schema](https://github.com/qmk/qmk_firmware/blob/aae819773be7a98e53e99aaa4a5fcb878fab2c43/data/schemas/keyboard.jsonschema#L420-L467),
and [P4.2 evidence](m4.md#p42--resolved-qmk-adapter).

## VIA definitions

The geometry lives in `layouts.keymap` as KLE rows. VIA uses certain KLE legend
slots as metadata. In normalized physical slot order, top-left is matrix
row/column; bottom-right is optional group/choice, center may identify an
encoder. Do not interpret arbitrary KLE label text as matrix coordinates for
plain KLE imports. Validate exact syntax, ranges and source dialect.

**Critical: packed option geometry.** Simply filtering choice keys by their
option labels is insufficient. Definitions often place nondefault alternatives
outside the default board extents for editing. Use default choice 0 for each
option; all options' choices are present in the source. Compute each choice's
coverage and translate alternate choice geometry to its default group's region,
preserving local spacing, rotation origins and non-key decals. Default board
bounds are based on unconditional/default keys. For supported axis-aligned
choices, compare extent sizes and coverage and require unambiguous alignment.
Never silently choose a translation for mismatched coverage, rotated options or
empty options without sufficient reference geometry; produce explicit diagnostic.
Keep source position/index in provenance; canonical alternative geometry is
already collapsed. Do not mutate it on each view change. Multi-choice labels
and boolean toggle labels map to explicit options and default IDs. Validate
unknown groups/choices. Use "Option N" and "Choice N" with a warning for
missing display labels when numeric references unambiguously define choices.
Keep numeric IDs as decimal strings in native options. Verify equal occupied
coverage including inert blockers after a single axis-aligned translation.
Two equal outer bounds with different internal gaps fail. Require validated
default coverage, translate alternate poses and explicit pivots together, and
retain source order. A decal with a matrix-like legend stays inert.

VIA layout docs note limitations on rotated option keys. Ordinary rotated
unconditional keys still supported. Encoder turns use a separate encoder address
(e0 -> index 0), optional push switch matrix, circular visual shape. Some optional
choices are decals or empty physical footprints; blockers noninteractive.
Matrix coordinates repeat legitimately across mutually exclusive choices.
Do not show matrix coordinates as keycap legends by default; expose inspector.

Sources: [VIA layouts](https://www.caniusevia.com/docs/layouts/),
[definition specification](https://www.caniusevia.com/docs/specification/),
[example definitions](https://github.com/the-via/keyboards).
Official reader is GPL-3.0; use the documented format, not its source code as
a dependency for MIT Keyviz. Compare behavior against externally run VIA and
permissively licensed references/fixtures.

## Vial definitions and saves

Vial shares much of VIA's KLE definition convention. Distinguish `vial.json`
(physical layout) from `.vil` save (logical map); do not claim arbitrary VIA
metadata is compatible with Vial. Reuse the common definition pipeline but keep
dialect-specific validators for layout options, matrix and encoders. Vial may
omit VIA USB identifiers; use explicit source document ID without guessing a
device. Validate documented custom keycodes/encoders only to extent needed for
view; unknown firmware settings remain opaque metadata or ignored with warning.
Test Vial-specific definitions and packed choices separately.

Sources: [Vial definition guide](https://get.vial.today/docs/porting-to-via.html),
[Vial QMK](https://github.com/vial-kb/vial-qmk),
[Vial GUI](https://github.com/vial-kb/vial-gui).
Saved maps need dialect/identity-specific decoder and matching board prior to
render. Large numeric IDs must preserve integer precision (parse as decimal
string or appropriate lossless parser when needed; not silently round JS Number).

## Logical import extensions

Add a separate `KeymapAdapter` accepting input and LayoutDocument. QMK saved
layers are ordered by chosen layout macro: require exact length and named
layout; map through source indices, not sorted geometry. VIA/Vial maps target
matrix positions and encoder indices depending on version. Retain opaque
firmware keycode strings/numeric representation; optional keycode catalog
formats legends but is not firmware interpretation. Explicit transparent/no-op
states; unknown code shown raw. Refuse automatic association based on similar
key count or matrix extents. Document versions and mapping diagnostics.

## Dygma Sonsei / Bazecor

The [Sonsei fixture](../tests/fixtures/keyboards/sonsei/) documents Bazecor's
separate Lens geometry source and linked public factory backup (a synthetic backup-shaped fixture is committed instead). The factory backup's
`keymap.custom` has 10 layers of 60 position slots, but only 56 physical keys:
indices 52–55 are holes; right thumbs physical 56–59 map to LED indices 52–55.
Use explicit positional target IDs, not LED order or visible-key count, and
preserve raw numeric codes without evaluating macros or guessing keycodes.
Geometry is not embedded in a backup. The derived native fixture is usable
without a new adapter; actual Bazecor import belongs to the logical mapping
extension. Group transforms and special thumb outlines need independent
visual checks; current rectangular cap geometry is approximate.

For the [Zoom65 Standard](../tests/fixtures/keyboards/zoom65/), QMK metadata
indicates one rotary encoder; its ANSI blocker layout has top-right push
matrix [0,14], but a rectangular source key. Derived native fixture explicitly
adds the circle/turn index. The older VIA file uses a different matrix and
no e0 label: surface that limitation rather than infer address equivalence.
Adafruit MacroPad supplies a real explicit VIA encoder marker.

## Future ZMK, Ergogen, KiCad

ZMK physical-layout tuples give w,h,x,y,rotation,rx,ry in centi-units and
centi-degrees; divide by 100 (clockwise positive). Keymap binding order follows
physical positions and matrix transform. A raw Devicetree parser must address
includes/macros, not pretend that any text input is complete. Prefer converted
JSON or preprocessed tuple input first. See [official physical layouts](https://zmk.dev/docs/hardware-integration/physical-layouts).
Ergogen parametric YAML/JSON should be evaluated by upstream tools rather than
reimplemented; convert resolved point geometry and coordinate orientation.
KiCad switch footprints need mm-to-u pitch, orientation and footprint selection.
Keep these adapters outside default bundle, with explicit provenance.

## Test strategy

Every adapter has hand-written minimal and synthetic edge examples, licensed
real-world fixtures, golden canonical output and diagnostics. Cross-format tests
compare equivalent board geometry and legends, including rotated pivot
translation and inactive choice exclusion. See [quality](11-testing.md).
