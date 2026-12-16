# 09 — Existing project research and reuse candidates

Research snapshot: 2026-12-15. Initial survey considered keyboard editors,
visualizers, configurators, geometry converters and image generators. This
follow-up inspected repository trees and selected source files for leading
candidates. Links identify upstream repositories/files; branch contents may
change. Source was read, not built, benchmarked or comprehensively tested.
Do not assume the project can be embedded or its package is published solely
because a package.json exists. Record exact upstream revision, dependency tree
and license when actually adopting code.

## Shortlist

| Rank | Repository | Evidence of relevant capability | Proposed use |
| ---: | --- | --- | --- |
| 1 | [KLE NG](#kle-ng) | Actual separable HTML/SVG exporters, Canvas editor pipeline, variant collapse | Reference + extract selectively |
| 2 | [kle-serial / fork](#kle-serial) | Dedicated parser, native KLE interpretation | Direct dependency after spike |
| 3 | [Keymap Layout Tools](#keymap-layout-tools) | Pure JS position, rotation, polygon and bounds helpers | Geometry/conversion reference |
| 4 | [Keyboard Layout Studio](#keyboard-layout-studio) | SVG editor and physical options | Reference + targeted algorithms |
| 5 | [Keymap Image Generator](#keymap-image-generator) | DOM-free HTML generator shared CLI/browser | Keymap/legend and image export reference |
| 6 | [Keylab](#keylab) | Small interactive React SVG component | Minimal DOM interaction inspiration |
| 7 | [Keymap Drawer](#keymap-drawer) | Strong visualization semantics, Python SVG | Feature specification |

New finding compared with initial research: the modern KLE NG source is the
closest evidence that multi-renderer geometry can work. Its exports are
string-based, not mounted interactive views, and its Canvas pipeline has
editor coupling; it is not an out-of-the-box drop-in Keyviz library.

## KLE NG

[Repository](https://github.com/adamws/kle-ng) ·
[Live editor](https://editor.keyboard-tools.xyz/) · MIT (repository listing).
TypeScript/Vue with a Canvas editor. Repository manifest inspected: private
application package `kle-ng`, version 0.55.0 on inspected master, using Vite,
Vue-oriented type checking, Vitest and Playwright. It references
`@adamws/kle-serial` from a tagged Git dependency. Do not install the application
as a runtime dependency.

| Source inspected or located in tree | Finding / reuse candidate |
| --- | --- |
| [LayoutRendererTypes.ts](https://github.com/adamws/kle-ng/blob/master/src/utils/layout-export/LayoutRendererTypes.ts) | Inspected; export input describes key pixel positions, per-label anchors, rotation origin, colors and secondary geometry; renderer returns string. Strong scene interface precedent. |
| [HtmlLayoutRenderer.ts](https://github.com/adamws/kle-ng/blob/master/src/utils/layout-export/HtmlLayoutRenderer.ts) | Inspected; builds standalone HTML/CSS document, uses shared constants and helper functions. Port ideas for body/top faces and labels; not an interactive mounted component. |
| [SvgLayoutRenderer.ts](https://github.com/adamws/kle-ng/blob/master/src/utils/layout-export/SvgLayoutRenderer.ts) | Inspected; polygon-clipping, label parser, SVG cache, Canvas measurement. Strong irregular outlines and export reference; dependencies and markup handling require isolation. |
| [layout-export index](https://github.com/adamws/kle-ng/blob/master/src/utils/layout-export/index.ts) | Inspected; exports both renderers and normalization/helper utilities. |
| [Canvas pipeline documentation](https://github.com/adamws/kle-ng/blob/master/docs/development/canvas-rendering-pipeline.md) | Inspected headings/sections; describes renderer, key and label painters, hit test, bounds, scheduling and caching. |
| [canvas-renderer.ts](https://github.com/adamws/kle-ng/blob/master/src/utils/canvas-renderer.ts) | Located; review actual draw calls and dependency on editor state. |
| [layout-options.ts](https://github.com/adamws/kle-ng/blob/master/src/utils/layout-options.ts) | Inspected; exports option grouping and choice placement/collapse. Explicit label-index constraints; credits kbplacer algorithm. Evaluate geometry and origin handling; audit original source license before extraction. |
| [geometry.ts](https://github.com/adamws/kle-ng/blob/master/src/utils/geometry.ts), [keyboard-geometry.ts](https://github.com/adamws/kle-ng/blob/master/src/utils/keyboard-geometry.ts) | Located; examine shared transform, bounds and key cap logic. |
| [export tests](https://github.com/adamws/kle-ng/tree/master/src/utils/layout-export/__tests__), [e2e](https://github.com/adamws/kle-ng/tree/master/e2e) | Located; strong candidate for behavior and test ideas. Do not blindly copy fixture data/screenshots. |

Extraction plan: create a synthetic irregular, rotated fixture; run standalone
export code or a thin copied test harness in an isolated spike, audit dependency
closure, test same geometry in both exporters and Canvas; compare with minimal
owned implementations. KLE NG's shared export input is in board-space pixels,
while Keyviz wants u-space and semantic state, so translate concepts rather than
adopt its data model. Verify union shape, caption placement, choice collapsing
and safe text handling. Stop extraction if it requires Vue store, caches,
rich HTML/SVG parser or editor internals; prefer a thin original implementation.

## kle-serial

[Original repository](https://github.com/ijprest/kle-serial) ·
[NPM](https://www.npmjs.com/package/@ijprest/kle-serial).
MIT. Inspected [package.json](https://github.com/ijprest/kle-serial/blob/master/package.json)
(0.15.1 in source) and [index.ts](https://github.com/ijprest/kle-serial/blob/master/index.ts).
Exports Key/Keyboard objects and Serial; imports JSON5. Key fields include
absolute positions, secondary geometry, rotation origin/angle, legend/color and
size arrays, nub, ghost, decal and stepped. Source includes tests. CommonJS
entry/declaration build means verify ESM interop and browser bundle.

[Fork adamws/kle-serial2](https://github.com/adamws/kle-serial2)
(manifest name @adamws/kle-serial, inspected 0.19.0): README expressly describes
changed Key shape/color semantics and fixes; installation guidance is Git URL.
KLE NG pins a Git tag. Verify compatibility with original KLE and compare
actual legend arrays and defaults. No assertion of NPM registry publication.
Both expose documented deserialize API. Prefer original if passing all fixtures
with simpler distribution; choose fork only if measurable correctness win and
reproducible dependency distribution. Wrap both behind adapter. Do not let their
Key type leak into canonical model.

## Keymap Layout Tools

[Repository](https://github.com/nickcoutsos/keymap-layout-tools) ·
[Demo](https://nickcoutsos.github.io/keymap-layout-tools/) · MIT.
Source tree has `helper-app`, `keymap-layout-tools`, `kicad-to-layout`. The
core [package manifest](https://github.com/nickcoutsos/keymap-layout-tools/blob/main/keymap-layout-tools/package.json)
declares 1.0.0, ESM, Lodash runtime.

- Inspected [geometry.js](https://github.com/nickcoutsos/keymap-layout-tools/blob/main/keymap-layout-tools/lib/geometry.js):
  `getPositionSizeRotation`, `getComputedParams`, `getKeyStyles`,
  `transformKeyPolygon`, `getKeyBoundingBox`, `getLayoutBoundingRect`,
  `bbox`, `bboxUnion`. It converts units to pixels and computes CSS rotation
  origin relative to key position; good comparison against our affine matrix.
  Test secondary geometry, negative positions and angle direction; don't assume
  QMK-like rectangular helper covers every KLE shape.
- Inspected [render.js](https://github.com/nickcoutsos/keymap-layout-tools/blob/main/keymap-layout-tools/lib/render.js):
  renders a textual aligned keymap table, **not** a graphical renderer.
- Inspected [Common/Layout.jsx](https://github.com/nickcoutsos/keymap-layout-tools/blob/main/helper-app/src/Common/Layout.jsx):
  React component imports shared bounds and origin normalization; child key
  placement is UI-specific.
- Located [KLE parser](https://github.com/nickcoutsos/keymap-layout-tools/blob/main/helper-app/src/Importers/KeyboardLayoutEditor/parser.js),
  [ZMK conversion](https://github.com/nickcoutsos/keymap-layout-tools/blob/main/helper-app/src/Importers/ZmkDevicetree/parse-layouts.js)
  and [KiCad tooling](https://github.com/nickcoutsos/keymap-layout-tools/tree/main/kicad-to-layout).
  Study data conventions for future adapters.

ZMK [physical layouts docs](https://zmk.dev/docs/hardware-integration/physical-layouts)
link this tool for conversion from KLE to QMK-like definitions. Prefer use as
a reference or extract minimal MIT-licensed helpers; do not import full demo
or assume the package is on npm.

## Keyboard Layout Studio

[Repository](https://github.com/ymkn/keyboard-layout-studio) ·
[Demo](https://ymkn.github.io/keyboard-layout-studio/) · MIT verified LICENSE.
A Vue/TypeScript application with interactive SVG editor, KLE import, QMK/Vial
export, per-key legends, multiple logical layers and physical options.
Inspected [layout-options.ts](https://github.com/ymkn/keyboard-layout-studio/blob/main/src/utils/layout-options.ts):
group/choice views and names separated from key editing, including keys with
unknown option assignments. Located
[layout-options-preview.ts](https://github.com/ymkn/keyboard-layout-studio/blob/main/src/utils/layout-options-preview.ts),
[rendering constants](https://github.com/ymkn/keyboard-layout-studio/blob/main/src/constants/rendering.ts),
[layout store](https://github.com/ymkn/keyboard-layout-studio/blob/main/src/stores/layout.ts),
[rotation and option tests](https://github.com/ymkn/keyboard-layout-studio/tree/main/tests).
Useful source-level follow-up: extract local coordinate, viewBox and interaction
handling. Export support is not proof of equivalent import support; check each
direction. Do not inherit whole editor or reproduce its UI.

## Keymap Image Generator

[Repository](https://github.com/whitehatnetizen/keymap-imgen) ·
[Demo](https://whitehatnetizen.github.io/keymap-imgen/) · MIT verified LICENSE.
Inspected [docs/vilimg.js](https://github.com/whitehatnetizen/keymap-imgen/blob/main/docs/vilimg.js):
2,149 lines at inspected source; DOM-free string-based HTML page generator
shared by browser and Python CLI via Playwright. Contains keymap/geometry,
QMK positional and Vial matrix mapping, ZMK parsing, bounds, keycode label
tables, layer and theme code. Functions include parseKeymap, parseZmkKeymap,
zmkLayouts, resolvePositional, corners, boundsOf. It is not a primary
Canvas backend; useful precedent for shared rendering and export consistency.
Keycode dictionaries and bundled layout data may have separate license.
Prefer extract independent algorithms only after provenance and parser
completeness review; no reliance on its matching heuristics without explicit
board identity. Useful for R13 logical export imports, printable themes,
combos/hold-taps and high-quality image generation.

## Keylab

[Repository](https://github.com/Keylab-dev/keylab) ·
[Demo](https://keylab-black.vercel.app/) · MIT verified LICENSE.
Inspected [KeyboardRenderer.tsx](https://github.com/Keylab-dev/keylab/blob/main/src/components/KeyboardRenderer.tsx)
(104 lines) and [parser.ts](https://github.com/Keylab-dev/keylab/blob/main/src/lib/parser.ts)
(70 lines). React component is compact, has key array/index selection props,
pixel-based layout and x+w/y+h extent calculations; parser handles basic
VIA KLE w/h and x/y increments and explicitly skips color/alignment. The
inspection establishes why it is **not** a sufficient universal parser or
geometry engine: bounds calculation shown is axis aligned and starts at zero;
rotation, negative bounds, optional choice and irregular geometry require
stronger implementation. Use as a minimal SVG interaction reference only;
avoid React dependency in core.

## Keymap Drawer

[Repository](https://github.com/caksoylar/keymap-drawer) ·
[Web app](https://caksoylar.github.io/keymap-drawer/) · MIT verified LICENSE.
Python CLI/web SVG generator for advanced mappings. Located
[KEYMAP_SPEC.md](https://github.com/caksoylar/keymap-drawer/blob/main/KEYMAP_SPEC.md),
[PHYSICAL_LAYOUTS.md](https://github.com/caksoylar/keymap-drawer/blob/main/PHYSICAL_LAYOUTS.md),
[physical_layout.py](https://github.com/caksoylar/keymap-drawer/blob/main/keymap_drawer/physical_layout.py),
[draw/](https://github.com/caksoylar/keymap-drawer/tree/main/keymap_drawer/draw)
including draw.py, combo.py and glyph.py. Excellent conceptual reference for
hold/tap/shift legends, layers, combos, style and multiple sources. No need for
Python backend or browser WASM here. Implement Keyviz's own semantic overlays,
review its config/data specs and borrow test concepts. Distinguish license of
glyphs, fonts and board data from code.

## Broader ecosystem

These are documented research leads, not all source-inspected in this pass.
Use links to verify continued activity, exact versions, licenses and individual
features during respective spikes.

| Project/source | Potential contribution | Disposition |
| --- | --- | --- |
| [Original KLE](https://github.com/ijprest/keyboard-layout-editor) | Established CSS/keycap model, original rendering behavior | Compatibility reference; older application code |
| [Key Layout Visualizer](https://github.com/matey-jack/key-layout-visualizer) | Physical representation separate from maps and effort/finger overlays | Architecture reference |
| [QMK Configurator](https://github.com/qmk/qmk_configurator) | Named layout/keycode mapping, wide keyboard support | Format reference; verify license before code reuse |
| [VIA app](https://github.com/the-via/app) | Variants, matrix IDs and live remapping | Behavioral comparison only; GPL concerns |
| [VIA Reader](https://github.com/the-via/reader) | Dedicated VIA JSON library | GPL-3.0; do not include in MIT distribution |
| [Vial GUI](https://github.com/vial-kb/vial-gui) | Vial dialect, encoder and matrix behavior | Specification/behavioral reference, Python |
| [ZMK Studio](https://github.com/zmkfirmware/zmk-studio) | Physical layout model, split/ergo, live state | Future adapter/reference; verify licensing |
| [Keymap Editor](https://github.com/nickcoutsos/keymap-editor) | Ergonomic keymap controls and advanced behaviors | Feature reference; verify current published source |
| [KeyPeek](https://github.com/srwi/keypeek) | Keymap visualization across firmware | Lead for mapping imports |
| [Typeart](https://github.com/swordfshh/typeart) | Svelte keymap editing | Lead for interactive mapping |
| [Ergogen](https://github.com/ergogen/ergogen) | Parametric staggering/splay, mirrored key geometry | Future resolved-data adapter |
| [kbdlayout](https://github.com/kbd-project/kbdlayout) | Separate physical/legend SVG models | Architecture reference |
| [Keebforge](https://github.com/kebabskal/keebforge) | Parametric visual ergonomic design | Future editing ideas |
| [splitKbCompare](https://github.com/jhelvy/splitKbCompare) | Layout comparisons | Overlay/compare feature |
| [kbd-mapper](https://github.com/dannyyy/kbd-mapper) | Multilayer diagram and export workflows | UX inspiration |
| [Keyplan](https://github.com/aaronsantiago/keyplan) | Editable legends and persistence | UX inspiration |
| [Keyboard Dev Toolkit](https://github.com/kevinx-key/keyboard-dev-toolkit) | Editor and manufacturing integrations | Later editing lead |
| [Keyboard Builder](https://github.com/rw3iss/keyboard-builder) | KLE/SVG drawing | Additional conversion lead |
| [kle_render](https://github.com/iandoug/kle_render) | Keycap-style visualization | Image styling research |
| [Keycaps](https://github.com/joric/keycaps) | 3D geometry | Future WebGL inspiration |
| [MODKEYS](https://github.com/nuroctane/nur-modkeys) | Browser keyboard visualization | Future 3D/asset study |
| [QMK Nexus](https://github.com/nathan-tebay/qmk-nexus) | Editor and matrix/keymap concepts | Later editor reference |

## Layout data sources

Prefer synthetic fixtures for redistributable tests. For real definitions record
URL, exact revision, file path, license/notice and any transformations:
[QMK keyboards](https://github.com/qmk/qmk_firmware/tree/master/keyboards),
[QMK API](https://github.com/qmk/qmk_api),
[VIA keyboards](https://github.com/the-via/keyboards),
[Vial QMK](https://github.com/vial-kb/vial-qmk),
[Keymap Editor community layouts](https://github.com/nickcoutsos/keymap-editor-contrib),
[ZMK](https://github.com/zmkfirmware/zmk),
[Vial default layouts](https://github.com/whitehatnetizen/vial-default-layouts).
Use upstream data locally on demand only as authorized; public GitHub access
doesn't automatically grant permission to relicense a corpus. Avoid bulk
redistribution initially.

## Build vs reuse conclusion

Forking an editor yields more UI features but tightly couples state and
geometry to one application and risks inheriting unrelated dependencies.
A single SVG library would also constrain HTML/raster parity. Instead,
own the canonical schema, affine math, scene, state and thin backend contracts.
Use a proven KLE parser, consider small polygon-union utility and selectively
extract verified, permissively licensed code from the source candidates.
Research spikes must demonstrate clear cost/correctness advantage.
No external code or assets are copied in this documentation commit.
