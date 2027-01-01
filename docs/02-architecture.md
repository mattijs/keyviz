# 02 — Architecture and package boundaries

## Design principles

1. Import adapters know external formats; the model does not.
2. Geometry is deterministic, pure and shared. Renderers do not recalculate
   rotations, shapes, visible variants or hit regions from source data.
3. Physical geometry, binding data, theme and interaction state have separate
   lifetimes; no keycode is necessary for a geometry-only view.
4. The library emits semantic events; consumers decide what a click means.
5. Framework-independent ESM, no forced global CSS, runtime network or framework.
6. Use proven parsers or small utilities where worthwhile, but own contracts.

```mermaid
flowchart TD
    Source[External layout or native JSON] --> Adapter[Adapter registry]
    Adapter --> Valid[Runtime validation and normalization]
    Valid --> Model[Canonical physical layout]
    Map[Independent binding document] --> Scene
    Model --> Geo[Variant resolver and geometry]
    Geo --> Scene[Semantic scene compiler]
    Style[Theme and interaction state] --> Scene
    Scene --> SVG[SVG DOM and serialization]
    Scene --> HTML[HTML and CSS DOM]
    Scene --> Canvas[Canvas and raster export]
    Scene --> Pick[Shared scene-space picking]
    SVG --> Events[View event adapter]
    HTML --> Events
    Canvas --> Events
    Pick --> Events
    Events --> Owner[Host or optional controller]
    Owner --> Reduce[Pure transition]
    Reduce --> Snapshot[State snapshot]
    Controls[Optional controls] --> Owner
    Host[Host controls] --> Owner
    Snapshot --> Controls
    Snapshot --> Host
    Snapshot --> Style
```

Scene output describes visible elements, primitive shapes, transforms, resolved
paint and legend placements, plus interaction regions. A backend maps it to its
own drawing technology while preserving the physical outline and binding semantics. An export uses a
fresh scene with transient state removed by default.

## Dependency directions

| Module | Responsibilities | Dependencies |
| --- | --- | --- |
| model | TS contracts, native parsing, validation, versioning | none |
| geometry | shape normalization, affine math, bounds, hit tests | model |
| bindings | keymap validation, address resolution, labels | model |
| appearance data | palette types, validation and defaults | model |
| scene | variant selection, matching highlights, paint, legends | model, geometry, bindings, appearance data |
| state | pure initialization, validated actions, immutable transitions | model, bindings, appearance data |
| controller | optional store, snapshots, subscriptions | state, scene |
| raster painter | draw primitives into portable context | scene types, geometry |
| raster targets | surface creation, fonts, encoding | painter contracts, platform APIs |
| adapters | format detection, external import and warnings | model, optional parser |
| renderers | independent drawing, DOM mount lifecycle and input, export | scene types, geometry, raster modules for Canvas only |
| controls | independent DOM controls and scoped CSS | controller public contract, shared theme validation |
| viewer | attach, local scene composition, OS preference bridge, optional controls | controller, state, scene, controls, injected renderer interface |
| playground | import UI and side-by-side test harness | all public exports |
| expo | runnable documentation and showcases | locally built public exports, staged examples and reviewed assets |

Do not let adapters import renderer code, renderer code import adapter code, or
the pure core import browser globals. Font measurement and actual rasterization
are explicit platform services. Unit tests run in Node without jsdom except DOM
packages. No global module-singleton state; multiple instances and SSR imports
must not throw just by importing a module.

## Repository layout (initial)

```text
keyviz/
  docs/                         # this specification
  src/
    model/                      # types, schema, validate, migration
    geometry/                   # primitives, affine, bounds, pick
    bindings/                   # mappings, addresses
    scene/                      # compile, style, legends, overlays
    state/                      # public pure transitions in core
    controller/                 # optional store, events
    raster/                     # portable painter and target contract
    adapters/{native,compact,qmk,via,vial}/
    renderers/{svg,html,canvas}/
    controls/                   # optional selectors and color mode toggle
    viewer/                     # attach, preference bridge and convenience viewer
    index.ts
  examples/playground/          # technical development harness
  expo/                         # interactive documentation and showcases
  site/                         # plain HTML personal keyboard catalog
  tests/{unit,contracts,browser,fixtures}/
  package.json
  tsconfig.json
```

## Private package

Use one local npm package named `keyviz` with `"private": true` from M0a.
The public GitHub repository and the package's distribution policy are
independent. Do not publish to any registry. No registry name reservation,
publish tokens or publishing jobs are needed. This applies to future workspace
packages too. See [ADR-0019](adr/0019-private-package.md).

The public API consists of supported entry points such as `keyviz/core`,
`keyviz/adapters/qmk` and `keyviz/renderers/svg`. Resolve them from a
local build, a local tarball or a browser import map pointing at staged
ESM. Never instruct consumers to install Keyviz by name from a registry.
Keep the main entry point free of eager adapter and renderer imports.
Build declarations and CSS, mark necessary CSS side effects and test
the built package in an isolated local consumer.

Importing core must work with no DOM types, global browser access, controls,
renderer CSS or adapter dependencies. Use `keyviz/viewer` for browser
attachment and `keyviz/controls` for optional controls. The pure compiler
resolves [appearance](16-theming.md) from explicit data. Only the browser
preference bridge observes the OS. No renderer owns layer or theme state.

[Expo](17-expo.md), the catalog and the playground share the Keyviz API.
Each owns its own pages and navigation. Expo runs against the local package
build and stages only the assets needed by its examples. No library module
depends on an example application. Keep all three outside package output.

### Entry points

The [M1 guide](m1.md) covers native and compact input through
`keyviz/adapters` and `keyviz/adapters/compact`. The [M2 walkthrough](m2.md)
uses `keyviz/core` and `keyviz/geometry` for scenes, state and projections.
The [M3a walkthrough](m3a.md) uses `keyviz/renderers/svg`,
`keyviz/renderers/html` and `keyviz/renderers/html.css` for DOM views. P3.3
provides `createKeyboard` in `keyviz/controller` and `attach` in
`keyviz/viewer`. P3.6 adds the standalone controls, optional styles, viewer
composition and preference bridge. The viewer does not import renderer
implementations or load CSS. The table also includes planned entry points
for the internal 0.1 milestone.

| Subpath | Scope |
| --- | --- |
| `keyviz/core` | Model, pure `createState`, `reduceState`, `compileScene`, themes and `findKeysByBinding` |
| `keyviz/geometry` | Affine math, outlines, bounds, viewport resolution and picking |
| `keyviz/controller` | Optional `createKeyboard` with immutable snapshots and subscriptions |
| `keyviz/controls` and `keyviz/controls.css` | Standalone DOM controls and opt-in styles |
| `keyviz/viewer` | Browser attachment, system preference bridge and composed viewer |
| `keyviz/renderers/svg`, `keyviz/renderers/html`, `keyviz/renderers/canvas` | Independent backends, SVG string and browser PNG export in their respective modules |
| `keyviz/renderers/html.css` | Scoped HTML renderer styles |
| `keyviz/adapters` and `keyviz/adapters/*` | Registry, native parsing and supported individual format adapters |
| `keyviz/adapters/compact` | Explicit compact authoring into a native layout |
| `keyviz/adapters/qmk` | Explicit import of one resolved QMK board into named native layouts |

Keep core, geometry and controller safe for Node and declarations without DOM
types. Core never imports the controller. State types live in core. Geometry
accepts plain data and has no dependency on the scene compiler. Browser
helpers never enter pure modules. VIA and Vial share an internal row
decoder. Keep it out of core, compact and QMK bundles and off the public
export map.
Export only implemented paths. Reserve
`keyviz/node` for a separately reviewed M8+ optional adapter.

## End-to-end flow

1. Accept text or parsed unknown input; explicit adapter is preferred; auto
   detection returns candidates and errors for ambiguous files.
2. The adapter constructs a native document plus diagnostics, preserving source
   identifiers/order and enough provenance to reproduce the conversion.
3. Validate schema and semantic invariants. Emit no layout on fatal errors.
4. Resolve a particular physical selection (named QMK layout or VIA options).
5. Resolve each active element to board-space geometry in canonical units.
6. Match a keymap to layout identity, variant and addresses, then compile scene
   using selected layer, theme and state. A geometry-only scene is valid.
7. Each renderer projects the scene into its own viewport and emits semantic
   events. A host can reduce actions and compile its own scene. In managed use
   the controller shares configuration and selection; each attachment composes
   local interaction and highlights without publishing a shared snapshot.
   Local viewport changes can reuse the scene.
8. Export uses the same scene compiler, explicitly controlling appearance,
   bounding box and output pixel dimensions.

## Extensibility and performance

Adapter/renderer registration is instance scoped; external plugins implement
small interfaces, not subclass-heavy internals. Core remains deterministic and
pure. Start with full scene recompute per semantic change and full redraw if
necessary; keep DOM nodes keyed by stable element IDs to preserve focus.
Measure before introducing dirty rectangles, workers, scene diffing, spatial
indexes or a reactive framework. Typical boards have fewer than 200 elements.

See [model](03-model.md), [geometry](04-geometry.md), [scene](06-scene.md)
and [API](08-api.md) for contracts.
