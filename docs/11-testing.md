# 11 — Testing, compatibility, security and quality gates

## Testing pyramid

1. Pure unit tests: schema, adapter parser output, rotation/affine inverse,
   polygon union, bounds, variant resolution, address mapping, scene paint
   and label precedence, controller state transitions.
2. Contract fixtures: same canonical expected geometry across source formats;
   per-backend conformance against the same scene; complete exported dimensions.
3. Real-browser functional tests: SVG/HTML focus/pointer, Canvas hit testing,
   resize, synchronization, loading local files and diagnostics, exports.
4. Visual regressions within each backend and theme (screenshots golden per
   browser/platform); compare geometric invariants rather than forcing pixel
   equality between unlike rendering technologies.
5. Manual exploratory and accessibility checks, dependency/license audits and
   clean package-consumer smoke tests.

Use deterministic synthetic fixtures by default, supplemented by pinned
redistributable or externally fetched real datasets if permissions permit.
Keep fixture provenance alongside, including source URL, revision, license,
authorship and changes. Original fixtures can be committed without external
keyboard data; do not bundle an entire GPL firmware corpus just for tests.

## Fixture matrix

Standalone KLE entries below are S01 research inputs and future compatibility
references. Run their native counterparts through the normal geometry, legend
and renderer tests. M5 exercises embedded rows through VIA/Vial definitions.
No 0.1 check requires a standalone KLE import.

| Fixture | Input(s) | Key cases / required assertions |
| --- | --- | --- |
| F01 3x2 macro pad | Native, compact, KLE, QMK, VIA | Key count, ordered IDs, equal outline/bounds, literal default legends |
| F02 60% ANSI-inspired | KLE/QMK/native | variable width, fractional staggering, cluster spacing |
| F03 ISO Enter | KLE/native + VIA | two overlapping rectangles -> one concave outline; no seam; notch not pickable |
| F04 stepped Caps | KLE/native | base vs face visual hints, physical outline preserved |
| F05 Planck-like grid | QMK/native | named variants, split/2u spacebar, order != coordinate sort |
| F06 Lily58 / Sonsei split | QMK/VIA/Vial/native | disconnected halves, column staggering, rotated groups, sparse position indices; synthetic negative coordinates |
| F07 Dygma Sonsei ergonomics | Bazecor-derived native + synthetic native/KLE | noncentral group pivots ±10°, irregular thumb profile approximation; synthetic arbitrary-angle and fractional-pivot cases |
| F08 Lily58-like | Native | noninteractive display decal, no positional index for decals |
| F09 Adafruit MacroPad RP2040 | QMK/VIA/native + synthetic turn-only | circle, explicit e0 and push matrix, independent addresses, display decal |
| F10 packed layout options | VIA/Vial | alternatives stored below/beside default, translate coverage, default & alternate same active extent |
| F11 WKL/HHKB bottom | VIA/Vial | conditional blockers, duplicate inactive matrix coords, multi-choice labels |
| F12 labels | KLE/native | 12 slots, unicode arrows/emoji, multiline, long/blank, font sizes, text escaping |
| F13 mapping | Native + future QMK/VIA/Vial saves | tap/hold, disabled/transparent, duplicate binding and mismatched geometry diagnostics |
| F14 invalid/hostile | all | nonfinite parsed numbers, zero size, invalid polygon, ambiguous format, malicious strings, oversized input |
| F15 viewport | Native | all-positive/all-negative coords, empty active view, no clipping at padded edge |
| F16 stress | Native synthetic 200 keys | performance, 3 synchronized views, high-DPR export |
| F17 overlapping active | Native | diagnostic and deterministic topmost pick, mapping ambiguity |
| F18 large IDs | future Vial | preserve 64-bit UID string precision, refuse unsafe numeric coercion |
| F19 Meletrix Zoom65 Standard | QMK/VIA/native | top-right knob in staggered 65% layout, push address, blocker, arrow cluster, legacy VIA definition without e0 |
| F20 Full-size | Native synthetic ANSI and ISO | 104 and 105 keys, separated navigation island, 17-key numpad, tall Enter and Plus. Pick gaps and last column |
| F21 TKL | F20 ANSI minus numpad | 87 keys, reduced bounds, same surviving IDs and positions, no picks in removed region |
| F22 Alice-style | Native synthetic | Two splayed alpha groups, split space, two B legends with distinct IDs, fixed outer columns. Pick both transformed centers |
| F23 40% | Native synthetic | Four short rows, two thumb spaces, missing number row. Switch to digits without changing geometry |
| F24 JIS-style | Native synthetic | Short spacebar between conversion keys, literal Japanese legends, extra bottom-row targets with independent names |
| F25 Multiple encoders | Native synthetic | Two turn addresses, independent push matrices. Changing one direction leaves both pushes and the other encoder intact |
| F26 Southpaw | F20 with left numpad | Translate numpad into negative x, keep address and source order. Check leftmost pick, gap, bounds and navigation |
| F27 Portrait macro pad | Native synthetic | 2 × 8 grid in a wide host. Height limits fit, side margins pick nothing, export stays upright |
| F28 Viewport | Paired example | Zoom at anchor, pan, fit, resize, clip, inverse pick and reset |
| F29 Isolation | Paired split and F17 | Filter before overlap picking, exclude hidden focus targets, empty subset, invalid target rollback |
| F30 Highlights | Paired example | Overlapping chord and action groups, theme switch, selection, independent export flags |
| F31 Binding queries | Paired example and F22/F25 | Multiple matches, inactive, transparent, disabled, tap/hold, raw and turn actions |
| F32 Independent views | Sonsei | One overview and one thumb detail share layer and selection. Local zoom and filtering stay independent |
| F33 Headless output | Paired example | Bare Node SVG, detached browser PNG and Node raster feasibility report |
| F34 Controlled state | Paired example | Compare host and controller transitions, immutable old states, errors, no-ops and notifications |

The [F20–F27 synthetic cases](../tests/fixtures/synthetic/README.md) keep
their authored counts, picks, bounds and binding expectations separate from
the native fixture builders. The pure checks run in
`tests/unit/extended-fixtures.test.ts`. F28–F34 reuse existing data with
explicit operations. Use these native cases in all applicable backends.

The [real keyboard fixture collection](../tests/fixtures/keyboards/README.md)
contains eight scenarios: WT60-D ANSI, WT60-D ISO, Prophet WKL, Planck rev6,
Lily58 rev1, Dygma Sonsei, Zoom65 Standard with rotary knob, and Adafruit
MacroPad RP2040. Source files are pinned and independently licensed; see the
[case manifest](../tests/fixtures/keyboards/cases.json) and
[provenance](../tests/fixtures/keyboards/sources.json). Reference illustrations
are generated offline, not actual renderer screenshots or blessed goldens.
Sonsei uses approximate Bazecor diagram geometry, separate linked factory backup, synthetic backup-shaped input and
sparse positional IDs; Zoom65's older VIA file lacks encoder metadata and does
not match QMK by matrix. Preserve these discrepancies in adapter tests.
The docs/examples pair remains a tiny synthetic starting fixture.

Run `python3 tests/fixtures/keyboards/tools/verify_fixtures.py` for corpus
integrity and structural assertions. Full conformance tests still need to be
implemented as Keyviz is built. Keep synthetic malformed/rotation/turn-only
fixtures in addition to real boards.

## First contract cases

The [synthetic corpus](../tests/fixtures/synthetic/README.md) includes
hand-calculated [expected results](../tests/fixtures/synthetic/expectations.json)
and input files for the M0 experiments. Run `npm test` to check their internal
consistency and the paired example. These tests exercise the data before
production adapters, model validation and renderers are available.

[expectations.json](examples/expectations.json) is hand-authored test data
for the paired [layout](examples/layout.json) and [keymap](examples/keymap.json).
Use the first two fields of each view to select state, then compare ordered
IDs and each element's ordered visible legend strings. Assert geometry for
every view at default settings. Points are in board u, contour tuples in
local u. For each invalid case start fresh, replace exactly one JSON Pointer
or submit the configure patch. Assert the first error code and path. Conflicting
resolved bindings are checked at attachment. A rejected command preserves
snapshot identity, revision, selection, DOM focus and notification count.
Do not regenerate these expectations from the implementation under test.

- M1 loads the pair in default state, then resolves all four cases. Inactive
  matrix (1,1) is legal in the one-spacebar view. Select k1 and space, switch
  to split and retain only k1. Add a valid encoder push and turn on the same
  body, then a second push to verify DUPLICATE_BINDING. Reject a push on the
  original turn-only element. Verify no-map and one-layer behavior.
- M2 checks the contour, bounds and picks, including the shared edge at
  (0.5,3). F15 checks empty, all-negative and all-positive independently.
  Define F17 separately from the approximate Sonsei overlaps.
- M3 drives all four views through the public API. On Sonsei switch layer
  "0" → "1" and assert physical index 56 (LED 52) shows 1056 → 1116,
  including accessible text. Positions 52–55 stay absent. At M6 test the
  indicated export size at both DPRs and preserve the captured palette.

## Additional contract checks

Use the [paired expectations](examples/expectations.json) as independent
inputs to assertions. Run the pure cases without a DOM, then repeat against
the public browser build. Include Canvas display and explicit output at M6.

- **F28–F29.** Start split in a 530 × 380 CSS px host. Fit, zoom at the
  given anchor, verify the same world point stays under it, then pan.
  Check both matrices and the shared-edge pick. Isolate only the left space
  and retry the same pick. Clear the filter. With zero padding, fitting both
  spaces yields the crop bounds but leaves other bodies eligible. Crop to
  the same bounds and check letterbox exclusion. Resize through zero, reset
  and verify the original fit. At DPR 2 CSS picks and export size are unchanged.
  Reject zoom 0, inverted crops and unknown IDs without altering the view.
  An empty filter has no hits, tab stops or companion entries.
- **F30–F31.** Use the [two groups](06-scene.md#highlights-and-binding-queries).
  On Base, k1 has shortcut paint and k2 has secondary paint with both labels.
  On Navigation, k2 retains only the physical group. Select and focus k2,
  switch mode and clear groups. Selection and focus remain. Reject an unknown
  style and an incomplete dark palette even while light is active. Run all
  `bindingQueries`. Give both B keys the same tap action and expect both IDs
  in document order. Change one to disabled and verify it matches only that
  flag. A matching legend without an action never counts. Test one raw-only
  Sonsei value and both encoder directions on F25.
- **F32.** Share one controller across SVG and HTML. Isolate and fit k48–k51
  in one. In the overview select k56 and change layer. Keep k56 selected in
  shared state and absent from the detail's drawing, tab order and hits.
  Restoring all IDs and resetting reveals the selection. Reversing the
  backends must give the same result.
- **F33.** Run [S07](research/10-packages.md#s07--headless-raster-feasibility).
  Assert full and cropped sizes and the four combinations of interaction
  and highlight inclusion in SVG and PNG. A highlighted key remains visibly
  marked in a clean export only when requested. A failed target releases
  resources and leaves mounted views untouched.
- **F34.** Start one/Base. Select k1 and space, switch to split, choose
  Navigation, replace the map with a copy renaming nav to Movement, then
  submit an invalid layer and repeat the current layer. Compare state, ordered IDs, actions, names, paint and
  diagnostics after every step. Only k1 stays selected after splitting.
  Mutate caller input after a successful replacement and verify prior and
  current snapshots remain unchanged. No-op actions retain reference
  identity. Rejections throw the same code and path in both paths and
  produce zero controller notifications. A successful visible change emits
  exactly once. Repeat with a view-local highlight and a shared color mode
  change; changing highlights alone must not advance the revision.
  [The controller unit test](../tests/unit/controller.test.ts) compares the full
  shared scene and state at every step against the host path; the
  [controlled state example](m3d.md#review-in-expo) also verifies mounted
  paint, independent highlight toggles, error recovery and reset at
  375 and 1280 CSS px in Expo and standalone.

## Compact input checks

At M1f write independent native expectations for the [compact example](05-adapters.md#compact-authoring)
and a compact rendering of F01. For F01 compare ordered element IDs, poses,
shapes and labels only. The original fixture has a different layout ID and
matrix addresses outside the compact subset. Compare text and frozen object
input in Node. Reparse the result as native JSON.

For the four-key example expect document ID `My Keyboard`, one layout `main`, ordered
IDs esc, q, space, knob, two center labels, a 6.25 × 1u spacebar and a
circle centered at (14.5, 0.5) on the board. No addresses are inferred.
Test an explicit document ID, empty keys, negative coordinates, literal
markup and empty labels. Native parsing and automatic detection must
never act as shortcuts to compact parsing.

Change one field per failing case. Expect `INVALID_SHAPE` at `/keys/2/w`
for zero width, `DUPLICATE_ID` at `/keys/1/id` for a second esc and
`INVALID_INPUT` at `/keys/3/w` for encoder width. Reject unknown fields,
nonfinite numbers, null dimensions and oversized lists. E1 shows a failing
edit and recovery to the same expanded layout.

## Source comparisons

Compare one scene across renderers in its actual coordinates. Across source
formats, keep original coordinates and IDs, join by verified matrix or an
explicit correspondence and test only declared differences. Measured x
offsets below are source VIA minus QMK for the pinned cases before any
viewport fit. Do not globally rebase the model or sort by coordinates.

| Case | Expected assertions |
| --- | --- |
| WT60-D ANSI | All 61 matrix matches, 15 × 5u content. Native and QMK match at zero offset; VIA is +2.5u x with the same y and sizes |
| WT60-D ISO | Compare QMK rectangular Enter with a native union in M4, then VIA in M5. The derived KLE reference shows the same lip. At (13.625,1.5) only the union hits Enter. At (13.625,2.5) both boards hit #, QMK matrix (2,12). Order differs |
| Lily58 | 58 matches at +0.5u x for VIA and Vial. Equal parsed layouts exercise ambiguous detection. Add a distinct synthetic Vial option and encoder |
| Planck | Explicit QMK LAYOUT_planck_1x2uC gives 47, first name gives 48. VIA choices give 47/48/46/44. Do not equate matrix and geometry dimensions |
| Prophet | Right Shift option 1 is one 2.75u key despite the Split label. WKL has 58 active and two inert blockers. Check raw VIA order independently of the grouped reference |
| Sonsei | k50/k51 and k56/k57 overlap by 9/65 × 35/65 and 7/65 × 35/65 u before rotation. Test transformed interior overlap picks k51 and k57 respectively |
| Zoom65 | Explicit QMK blocker 67 vs first layout 71 vs legacy VIA default 69. Only the native enhancement supplies a circle and turn index with push (0,14) |
| MacroPad | Explicit VIA e0 plus matrix (0,2). Native adds a display. Thirteen interactive bodies, display inert |

The [QMK adapter tests](../tests/unit/qmk-adapter.test.ts) replay F01 and the
independent WT60-D rows and picks through normalized documents. They also
exercise pinned named Planck variants, Lily58 thumbs, unresolved placeholder
geometry, literal labels, API provenance, an off-center rotation, and a
repeated matrix address with working position binding. Negative cases assert
source paths and check limits, frozen data, accessors, prototype-like names
and malformed geometry. The [registry tests](../tests/unit/layout-adapters.test.ts)
check native by default, explicit QMK opt-in, candidate order, source paths,
metadata warnings and rejection without a partial document. They assert that
`match` does not outrank `possible`. The [Expo walkthrough](m4.md#review-in-expo)
checks Planck's 47/48-key change, native auto-detection, ambiguity and invalid
input recovery in a built consumer.

### M4 DOM geometry parity

The [P4.4 browser contract](../tests/browser/qmk-renderers.spec.ts) mounts the
same scene into both DOM backends through staged public entries. Independently
project the F01 expectations and native WT60-D rows, pinned Planck and Lily58
rectangle positions, and hand-calculated synthetic rotation corners. Check
scene and DOM order, key geometry and labels, and each board-space probe against
both the browser hit target and actual activation. Test the same hosts after
resize, at 530 × 180 and 320 × 230 CSS px, with the existing 0.5 CSS px
position tolerance. Measure the rotation corners rather than the screen bounding
box alone. Confirm the ISO notch using hit tests, not its bounding box.

Run `npm run test:browser -- --browser=all tests/browser/qmk-renderers.spec.ts tests/browser/dom-renderers.spec.ts -g 'P4.4'`.
The [native DOM tests](../tests/browser/dom-renderers.spec.ts) also run F03/F04/F06/F07:
the concave notch, full stepped-key hit target and inert decal, negative rotated
clusters, and off-center oblique pivot. This does not imply QMK imports those
native features. See [P4.4 results and limitations](m4.md#p44--svg-and-html-geometry-parity).

Add separate VIA v2, VIA v3 and Vial cases. For S05 test equal bounding boxes hiding a different
gap, a translated pivot, unknown option and unsupported rotated choices.
Document the subset proven per dialect and an explicit diagnostic for the rest.

## Exact geometry and state contract tests

- Rotate local points with off-center pivot: p=(2,1), pivot=(1,1), 90 degrees
  yields local (0,0)->(1,2) and (1,0)->(1,3). Verify inverse round trip and
  transformed bounds by known extrema. Test 0, negative, 360, random angles.
- Circle analytic bounds independent of rotation (only center moves). Composite
  outline union area equals sum minus overlap. An isolated ISO notch returns none, a populated board may hit a neighbor,
  boundary is inclusive by explicit policy. Pointer in clipped CSS corner still
  picks physical shape only if region policy says so.
- Scene geometry excludes hidden choices and matches source expected alignment;
  no zero initialization bias for bounds; padding includes strokes as designed.
- Matrix labels are metadata for VIA/Vial. Preserve literal native legends.
  Verify that explicit mappings work independently of displayed legends. Variant change preserves valid
  IDs and clears inaccessible focus/selection. Source-order QMK maps remain
  correct even if keys are arranged out of reading order.
- Scene output stable against repeated compile of same inputs (deep equality).
  Source doc and scene immutable; caller cannot mutate state through snapshot.
- Every backend reports expected key ID for the same viewport point; SVG/HTML
  pointer and keyboard activation semantics agree; Canvas companion keyboard
  list if interactive. Layer/selection events should fire exactly once.
- Test disposal, repeated mount/unmount, multiple viewers in same page, CSS
  isolation, detached container, resize, cancelled pointer and stale export.
  No listener or subscriber leak and focus retained across state-only updates.

Use property tests for transforms/inverses and bounds containment if helpful.
Record random seeds. Pure assertions ~1e-8u tolerance; browser measurements
~0.5 CSS px, rounded pixel allocations expected. For cross-renderer comparison,
measure visible transformed anchor points/shape extrema against scene. Do not
compare HTML getBoundingClientRect of clipped shape as if it were precise polygon.
Canvas inspect drawing data/hit tests and rendered pixel bounds.

## Composable controls and appearance

Exercise [R15](15-controls.md) and [R16](16-theming.md). Run state assertions
without a DOM, then exercise actual controls in the browser. Test each change
after establishing the initial snapshot. Count notifications for the command
in isolation from separate pointer and focus transitions.

| ID | Action | Required evidence |
| --- | --- | --- |
| C01 · M3 | Viewer with layer controls, second standalone selector and host select bound to one keyboard | Change each in turn and call setLayer. All display the same ID and both views update. One revision per effective change, zero on repeat. Focus stays with initiator |
| C02 · M3 | Remove map, install single layer, restore multiple, reorder, rename and remove active ID | No phantom layer. Controls hidden below two, preserve ID when possible, otherwise first. Next and previous wrap. No duplicate listeners |
| C03 · M3 | Host-only UI and a second independent board | No built-in toolbar or CSS required. Changing one never changes the other. An explicit page-wide mode switch preserves distinct palettes and selected layers |
| C04 · M3 | System dark at mount, switch to explicit light, signal light then dark, return to system | Requested mode and resolved mode both observable. Ignore signals during explicit mode for rendering. Resolve latest dark immediately on return. Node fallback light. Last disconnect removes listener |
| C05 · M3 | Replace theme through UI and externally, including updated colors under the same ID. Change mode | Preserve role overrides, IDs, picks and geometry. Repaint controls and both views without remount. Configure layer + mode once. A patch with an obsolete style field or invalid palette commits neither |
| C06 · M3 | Keyboard activation; local focus, hover and highlight paint; simultaneous holds, cancellation, rejected shared update and repeated teardown | Enter/Space activates once and shares selection when enabled. Only the actual focused key has a ring. Each press lasts until its last local owner lets go. No peer repaint or revision on local changes. A theme conflict preserves all drawings, focus and the snapshot. Teardown leaves no stale callbacks and preserves host DOM |
| C07 · M5 | Named layout and option selectors beside host controls | Rebuild only affected options. Preserve valid choices on layer change. Incompatible map rejects layout change and restores control value. No stale focus or selection |
| C08 · M6/M7 | Change theme, layer and OS mode during async PNG export, then dispose | Captured appearance in PNG and SVG, no controls or transient state. Static Canvas matches. Verify all three integrations from staged ESM without external traffic |

Extend C01 by setting the [selector properties](15-controls.md#styling-a-selector)
on only one wrapper. Check the closed field and keyboard focus before and
after a layer change. The sibling selector keeps its own colors. Styling
alone changes neither revision nor scene.

For C02 replace a map with a copy that changes only the selected binding's
explicit legend. Keep layer IDs, titles and raw values identical. Verify
one revision, updated visible and accessible text in both views, stable
selection and an unchanged previous snapshot. Submit a copy with a duplicate
target. Expect `DUPLICATE_BINDING`, no revision and no partial repaint.

Review the [visual checklist](16-theming.md#visual-review-before-baselines)
before recording initial screenshots. Test a clean 15 × 5u board with 0.15u
padding and no other extents at 120 px/u → 1836 × 636 px on DPR 1 and 2.

## Browser and export tests

M3a runs [DOM conformance](../tests/browser/dom-renderers.spec.ts) against
both staged public renderer entries. It measures authored outline landmarks
at up to 0.5 CSS px, checks native clips just inside and outside the ISO
notch and circular edge, and uses the authored picks for the paired scene,
F03, F06, F07, F15, F17 and F20–F27. The HTML ISO Enter regression checks
normal and selected strokes and keyboard focus against the authored contour,
including both notch edges after resizing, without a screenshot golden. F12
covers literal text and bounded legend clipping. Also covered: inert items,
responsive fit, once-only input, focus ownership, cancellation, zero size and
remount. The Expo check runs
`/renderers/keyboard/` and its standalone page at desktop and phone sizes,
including source fidelity, shared selection, reset, and touch emulation.
The [legend painting regression](../tests/browser/svg-legends.spec.ts) uses
screenshots with legends shown, hidden and with the line clips disabled.
Glyph height spans the outer edges of occupied raster pixels: it adds a
projected half-pixel at each end of the pixel-center span in the legend's
local vertical axis, using the line rotation, fit scale and screenshot DPR.
Bounds and center checks still use the pixel centers.
It compares the painted edges of Ctrl and Backspace to the same lines
without their box clips, checks their horizontal alignment against the
resolved centers, and directly compares vertical ink centers between SVG
and HTML for every Base Split line, including Vol and Space. It checks
1280 and 375 CSS px under default page styles and inherited
`geometricPrecision` (which exposed earlier SVG font layout errors).
No screenshot baselines are recorded at this checkpoint. CI runs the full
suite on Chromium; to check this focused regression on installed Chromium,
Firefox and WebKit builds, run:

```sh
npm run test:browser -- --browser=all tests/browser/svg-legends.spec.ts
```

P3.3 covers the DOM-free [controller contract](../tests/unit/controller.test.ts)
and [C06 attachment](../tests/browser/viewer-attach.spec.ts) against the staged
exports. The browser tests measure edge and fill paint and ring visibility
in both directions, press ownership within and across views, cancellation
and variant/layout removal. They also check layer-query membership, scoped
Escape, clean export, atomic rollback for a conflicting local highlight,
revision and repaint counts, and repeated detach/dispose.
The [layer-switching walkthrough](17-expo.md#worked-example-and-acceptance-test)
checks synchronized selection, visible and accessible live-edit labels, rollback
and reset at 375px and 1280px, using the Expo shell and standalone source.

P3.4 covers the renderer portion of C05 in
[`dom-appearance.spec.ts`](../tests/browser/dom-appearance.spec.ts). It
checks flat fill pixels on the rectangle, knob and continuous ISO contour,
hover/press, selection and focus, forced colors, keyed node identity and
physical picks in both modes. It also checks an external same-ID palette
replacement, scoped overrides, a single layer/mode update and atomic rejection
of an invalid inactive palette or obsolete style input. The
[appearance walkthrough](17-expo.md#worked-appearance-example) exercises host
controls, UI theme edits, reset, failure recovery and independent boards at
both widths in the Expo shell and standalone. The legend painting regression
also runs the flat Base Split ink checks at both widths in light and dark
using the same assertions and tolerances. The host-only appearance walkthrough
covers C03 without the controls stylesheet or a viewer toolbar.

P3.6 covers mixed controls and viewer lifecycle in
[`controls.spec.ts`](../tests/browser/controls.spec.ts): native radio arrows
inside a form, focus fallback, literal names, scoped and forced colors,
map replacement and rollback, system mode observation, live theme edits and
viewer cleanup after a failed mount. A [DOM-free preference test](../tests/unit/system-color-mode.test.ts)
asserts fallback light, reference counting and the last signal while an
explicit mode is active. The [M3c walkthrough](m3c.md#review-in-expo) covers
both renderers and all three control integrations in Expo and standalone.

P3.7 repeats F28–F32 against mounted public exports. The
[DOM renderer tests](../tests/browser/dom-renderers.spec.ts) check projected
DOM landmarks, actual pointer input, native hit clipping, keyboard focus and
DPR 2 crop paint (including a partly clipped legend). They also cover rejected
camera updates, empty/zero-size input, and positive intersection tests for
a tangent circle and concave notch. The
[attached-view tests](../tests/browser/viewer-attach.spec.ts) reverse both
backends for the Sonsei overview/detail and check hidden input cancellation,
host-owned holds, variant/layout framing, palette rejection, accessible
descriptions and query updates. The [M3v walkthrough](m3v.md#review-in-expo)
links the two staged examples; the browser suite checks each in the Expo shell
and standalone at phone and desktop sizes, including source fidelity and a
missing-data diagnostic.

The [unbundled smoke](../tests/browser/renderer-package.spec.ts) installs an
actual local tarball offline, checks Node imports and consumer declarations,
and serves the installed ESM and CSS byte-for-byte over loopback HTTP.
The plain HTML page uses an import map resolved from the package exports and
first mounts HTML using `attach` without a toolbar or controls CSS. A second
plain HTML page mounts a viewer and standalone selector with the optional
stylesheet and verifies synchronized updates, scoped styles, distinct local
highlights, native focus locality and disposal. The packed check also hides
and restores real HTML hit targets, crops a mounted SVG without renderer CSS,
and typechecks the immutable viewport API from `keyviz/geometry`. The same
packed check runs and typechecks `keyviz/adapters` and the explicit QMK subpath
without DOM types. It checks that importing the registry does not load QMK or
compact and importing the QMK subpath does not change the default registry.
The SVG host runs `createState`, `reduceState` and `compileScene` without
requesting the controller, viewer, controls, adapters or CSS. A bare Node
consumer also compares host and managed selection through the installed
subpaths. Core and controller load no DOM modules, importing the viewer loads
no backend or CSS, and each renderer is independent of the controls.

- Start with the [M0a Chromium smoke test](19-development.md). For renderer
  coverage use Chromium, Firefox and WebKit Playwright projects and document
  exact versions.
  Add manual iOS Safari and macOS desktop checks for touch, CSS clip-path,
  file import and Blob download. Legacy IE is outside the support target.
- Screenshots: flat keys in dark/light, phone (~375 CSS px), desktop
  (~1280 CSS px), DPR 1/2, active selection, encoder and rotated board. Keep
  fixture, browser, viewport and font pinned; screenshot threshold small and
  review every intentional update.
- Detached SVG: parse XML, verify viewBox, dimensions, namespace, self-contained
  styles; no scripts/unsafe external references, no clipped strokes, optional
  transparency, exact literal labels. Open export in browser separately.
- PNG: Blob MIME, image decode, integer width/height, alpha sample in background,
  corners within padding, expected density, no selected state by default. JPEG
  background and unsupported MIME tests optional. Export huge target fails
  before allocation. Test closed/detached views and missing assets.
- Test vanilla JS bundled and unbundled consumption, static page via HTTP
  (not file:// assumption), TS consumer declarations, CSS import, tree-shaking
  smoke. npm pack inspection rejects Expo, catalog and playground files,
  fixtures, dev secrets, source maps with
  unnecessary content and unintended third-party assets.

## Expo browser checks

Use the [Expo inventory](17-expo.md#example-inventory) and the
[worked layer example](17-expo.md#worked-example-and-acceptance-test)
as the first complete walkthrough. Start the harness in E0 with the index.
Discover every ready route from the staged inventory. Keep the expected
result in the test independent of the demo's output.

| Check | Required evidence |
| --- | --- |
| Discovery | Unique route, requirement and browser test mapping. Every ready example and showcase is linked from the index and reloads directly over local HTTP |
| Isolation | Serve only the staged Expo root. Block external requests, reject missing assets and unexpected console or page errors. No access to project source paths |
| Behavior | For every route assert an initial result, exercise its main action and assert a meaningful visible change or expected diagnostic. Verify recovery for failure examples |
| Source | Compare displayed source with the files actually loaded or their declared markup region, allowing line ending normalization. Check paths, input data and copy output. Smoke-test the minimal copied embed outside the Expo shell |
| State | For stateful pages reset twice and repeat the action. Verify initial values, focus, synchronized controls and no duplicate events. Verify cleanup on unmount |
| Accessibility | Keyboard operation, readable labels, visible focus and phone/desktop layouts. Keep wide code or diagrams from widening the page |
| Export | Decode the actual downloads, verify the captured layer, theme, bounds and transparency, and confirm no control UI or transient state leaks into the file |

Run affected routes during development and the full ready index in Chromium
on pull requests. Include Firefox and WebKit in the existing broader matrix.
At E7 compare documented capabilities with the inventory so missing routes
cannot silently reduce coverage. Test optional integrations when included.
These checks supplement the lower-level geometry, API and renderer tests.
The [P3.5 review](m3d.md#renderer-review-in-expo-p35) measures mounted SVG and
HTML at 375 and 1280 CSS px, tests local scrolling and inert regions, and
can capture inspection screenshots without creating baselines. Actual
200% browser zoom is a separate manual check.

The [E4 checks](../tests/browser/expo.spec.ts) run the
[anatomy and comparison walkthroughs](m4.md#e4--keyboard-anatomy-and-common-scale-comparison)
in the shell and standalone at 375 and 1280 CSS px. The anatomy test checks
reference coordinates and both the Enter-only and full-board picks. The
comparison measures the browser's rendered 1u targets across boards instead
of trusting their scale labels. Both test keyboard input, double reset,
missing-data recovery and the staged source inputs. The ready-route check
also verifies the copyable source bytes and local-only requests.

## Catalog consumer integration (M3–M7)

Use the [personal keyboard catalog](14-catalog-example.md) to test local
package consumption on realistic static pages, distinct from the playground
and geometry fixture tests. C1 covers the first three live native previews,
all eight editorial profiles, reference navigation and a standalone embed.
The [catalog staging checks](../site/test_build.py) compare every named Sonsei
binding with the original, reject bad layer or position data and check local
links and notices. The [catalog browser suite](../tests/browser/catalog.spec.ts)
blocks external traffic and checks desktop keyboard use, phone-width touch,
no-JS navigation, failure and recovery, and an exact standalone copy. Both
suites are part of the standard checks. See the [C1 walkthrough](c1.md)
for commands and remaining hands-on checks. [C2](m4.md#c2--catalog-pcb-and-format-references)
adds verbatim QMK and native ISO staging checks, independent 60% viewers,
Jules’s host layer controls and import failure recovery at 375/1280 CSS px.
Do not treat reference drawings as renderer screenshot goldens.

### Sonsei catalog check

At C1 open `/boards/sonsei.html` in each DOM backend. Select the inner
right thumb (`k56`) and use the dropdown by keyboard to switch from
**0 · Base** to **1 · Navigation**. Check that Enter becomes Esc on that key
and J becomes a left arrow on `k31`, including accessible names. Keep the
thumb selected, focus on the picker and all 56 hit regions fixed. Switch
color mode and renderer and confirm the active layer and selection survive.
Return to Base and check the original labels. Repeat with touch at phone
width. Block the named map and check the [fallback](14-catalog-example.md#preparing-the-example-layers).

Check the numeric map independently in both the catalog reference case and
[Expo’s renderer review](m3d.md#renderer-review-in-expo-p35): `k56` still
reads `1056` then `1116`. Only the Sonsei build preview supplies readable
legends.

## Accessibility

SVG keys expose role/button, keyboard focus and name. HTML actual buttons.
Labels meaningful with tap/hold/encoder info, focus outline visible against
theme. No color-only selection, enough touch targets via responsive zoom/scroll
without geometry distortion. Logical stable traversal order follows source,
document visual-order option later. Do not capture Tab. Enter/Space activate;
Escape clear if chosen by viewer, no host-global intercept. Keep focus during
updates and provide predictable fallback if key disappears. Canvas interactive
mode includes semantic alternate UI; if no alternate is mounted, expose it as
static image instead. Test keyboard-only, high contrast/zoom 200%, screen reader
manual VoiceOver/NVDA where available and automated axe. Document known limits,
including densely packed physical keys at small scales.

## Security and resource limits

Treat imported layouts/keymaps as untrusted data. Provide configurable limits
with these defaults. JSON text is limited to 2 MiB, nesting depth to 64 (root
at depth zero) and traversal to 1,000,000 values. Object input counts its
string values and field names against the UTF-8 byte budget. There are at most
1,024 named layouts, 2,000 elements per layout and 10,000 elements in total.
Allow up to 128 options per layout, 128 choices per option and 128 layers,
<=128 polygon vertices or <=32 union rects per element, abs coordinate <=10,000u,
legend <=512 code points, <=16M raster pixels and max 8192px dimension.
Count text as UTF-8 bytes. Reject count violations before structural
validation. Return at most 100 ordered native validation errors per pass. For already parsed input require plain JSON data
and apply the same structural limits, including 100,000 total bindings and
50,000 total legend entries per document. Reject accessors, cycles, unknown
native fields and XML-invalid characters. Bound normalization before invoking
a third-party parser. Validate appearance with the same constrained hex grammar.
These are initial protective policy, not wireless keyboard standards; reject
or document override before expensive work, verify limits on mobile in M6.
Bound traversal before parsing via input length and after parse with iterative
walk to prevent deep recursion. Strict JSON default; never eval KLE raw data.
Check finite arithmetic and coordinates after unit conversion and transformation.
Normalize known fields without arbitrary object spread, map unsafe property names
through Maps/null-prototype or reject reserved keys. No executable behavior
from JSON or prototype pollution. Fix parser vulnerability if dependency audit
finds one. Fuzz malformed nested arrays, invalid unicode, `__proto__`,
`constructor`, hostile colors, CSS url(), script-like text and SVG/XML injection.
Use DOM textContent and explicit attribute handling; export escapes text/XML.
No arbitrary HTML/SVG label markup, CSS from imported files, dynamic script,
remote asset fetch, WebHID or telemetry by default. Explicit trusted asset
resolver only, CORS/taint and size limits, revoke generated URLs. Reject
untrusted JS objects with unsupported prototypes/accessors or document API
accepts only JSON-compatible data; do not evaluate getters as if JSON.

## Performance targets (provisional)

Benchmark 200-key board on documented reference laptop and a real mobile
device: parse+compile <100ms typical, first mount <150ms typical, state-only
update <16.7ms median (measure p95 and record), high-DPR export within 1s on
desktop for 2MP. These target responsiveness, not hard hardware-independent
guarantees. Benchmark three simultaneous viewers; avoid blocking per pointermove.
If failing, profile before optimizing; key node reconciliation, batching,
memoized geometric scene independent of layer/theme, then worker/dirty rects
only if necessary.

## Private package check

From M0a, run this assertion in the package directory in CI before building.
Apply it to every first-party package if the repository later uses workspaces.

```sh
node -e "require('node:assert/strict').equal(require('./package.json').private, true)"
```

Missing, false or string values must fail. Verify with temporary copies.
Never test the guard by attempting publication. At M7, run `npm pack` into
a temporary directory, assert the archive excludes `expo/` and its staged
assets, verify the archived manifest also has boolean
`private: true`, inspect the file list and install the local tarball in a
disposable consumer. Verify every implemented [entry point](02-architecture.md#entry-points),
stylesheet and declaration. Compile a Node consumer without DOM libraries
for core, geometry and controller. Verify importing core pulls in no store,
controls, CSS, native graphics library or renderer. In a separate bare Node
process call the SVG serializer with no browser globals.
Keep the tarball out of Git, CI uploads and release assets.

## CI gates

On pull requests: package privacy, formatting/lint, typecheck, unit and contract tests, build,
packaging smoke, Chromium browser tests including ready Expo routes; full Firefox/WebKit and visual tests
before release or on nightly CI (expand if fast enough). Verify docs links and
JSON fixture syntax. Track contract coverage across adapters and renderers
rather than chasing line percent. No accepted implementation milestone without
tests listed against its requirements and review of warnings/known limitations.
