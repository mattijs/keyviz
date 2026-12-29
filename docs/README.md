# Keyviz design dossier

Start with the [M1 API guide](m1.md) and [M2 walkthrough](m2.md) for the implemented library and
[Expo](../expo/README.md) for runnable examples. The design documents
include future milestones. The roadmap defines release gates and the
[architecture decision records](adr/README.md) record rationale and decision
history.

| Document | Purpose |
| --- | --- |
| [01 Scope](01-scope.md) | Goals, users, priorities, non-goals, acceptance criteria |
| [02 Architecture](02-architecture.md) | Module boundaries, data flow, package layout |
| [03 Canonical model](03-model.md) | Versioned physical model, bindings, identities, variants |
| [04 Geometry](04-geometry.md) | Coordinates, shapes, bounds, picking, zoom, pan, fit, crop and isolation |
| [05 Format adapters](05-adapters.md) | Native and compact input, QMK, VIA, Vial, deferred KLE and diagnostics |
| [06 Scene, themes and state](06-scene.md) | Scene data, binding queries, highlight groups and interactions |
| [07 Rendering backends](07-renderers.md) | SVG, HTML/CSS, Canvas, portable raster targets and headless exports |
| [08 API and integration](08-api.md) | Public TS/JS contracts, pure state transitions, optional controller and lifecycle |
| [M2 scene inspector](m2.md) | Review geometry, viewport projections, highlights and host-owned state |
| [M3a DOM renderers](m3a.md) | Mount and compare independent SVG and HTML views |
| [M3c composable controls](m3c.md) | Share one keyboard across viewer, standalone and host controls |
| [M3v viewports and highlights](m3v.md) | Frame and annotate attached views independently |
| [09 Existing project research](research/09-projects.md) | Source-level comparison and reuse strategy |
| [10 Dependency research](research/10-packages.md) | Packages, licensing, selection gates and experiments |
| [M0 trial guide](research/trials/README.md) | Repeat the [KLE](research/s01-kle.md), [geometry](research/s02-geometry.md) and [validation](research/s03-validation.md) comparisons outside the package |
| [11 Testing and quality](11-testing.md) | Fixture matrix, unit and browser tests, accessibility, security |
| [12 Roadmap](12-roadmap.md) | Ordered work packages, milestones and definition of done |
| [13 Risks and open questions](13-decisions.md) | Risk register and unresolved choices |
| [14 Personal keyboard catalog example](14-catalog-example.md) | Plain HTML consumer site, varied renderer integrations, collection profiles and fixture pages |
| [15 Composable controls](15-controls.md) | Viewer, independent controls, host integration and accessibility |
| [16 Appearance and theming](16-theming.md) | Color modes, palettes, styles, resolution and visual review |
| [17 Expo](17-expo.md) | Interactive documentation, focused examples, showcases and source conventions |
| [18 Review checkpoints](18-review-checkpoints.md) | Maintainer checks and expected outcomes |
| [19 Local development](19-development.md) | Pinned tooling, clean install, playground and verification commands |
| [Implementation plan](../PLAN.md) | Current assignment, independent review and approval status |
| [Expo directory](../expo/README.md) | Authoring guide and local preview |
| [Architecture decision records](adr/README.md) | ADR convention, template, decision index and individual records |
| [Real keyboard fixture corpus](../tests/fixtures/keyboards/README.md) | Eight board configurations, source layouts, reference diagrams, provenance and checks |
| [Example physical layout](examples/layout.json) | Draft native format illustrating variants and rotation |
| [Example keymap](examples/keymap.json) | Separate binding data |
| [Paired example expectations](examples/expectations.json) | Ordered IDs, layer legends, geometry, picks, viewports, queries, exports and failures |
| [Catalog site directory](../site/README.md) | Planned static consumer site and editable build data |
| [Draft catalog profiles and research](examples/catalog/README.md) | Sample component choices and pinned source research |

## Starting an assignment

Use the [roadmap task table](12-roadmap.md#early-assignments) to find the
smallest relevant contract and test cases. Resume from [the plan](../PLAN.md). For changes that
cross boundaries, model rules live in 03, scene data in 06, controller
semantics in 08, control behavior in 15 and appearance in 16. Resolve conflicts
against accepted ADRs and report ambiguities before changing expectations.
For user-facing changes, follow the [Expo delivery track](12-roadmap.md#expo-delivery-track)
and include the [browser evidence](11-testing.md#expo-browser-checks) in the task.

## Reading order

1. Establish requirements and contracts (01–04).
2. Confirm source-format behavior and the library boundaries (05–08).
3. Review controls and appearance (15–16), then prepare the fixtures before running the reuse and dependency spikes (09–10).
4. Build using the test plan and milestone gates (11–12).
5. Review and record significant decisions in [ADRs](adr/README.md); track
   open questions and risks in [13](13-decisions.md).

Proposed API names and schema fields are intentionally consistent across the
documents. They are subject to change before the internal 0.1 milestone.
