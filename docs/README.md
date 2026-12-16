# Keyviz design dossier

**Status:** proposed architecture, 2026-12-15. These documents are the starting
specification, not claims about an existing implementation. Revise them when
spikes reveal better approaches. The roadmap defines release gates; the
[architecture decision records](adr/README.md) record rationale and decision
history.

| Document | Purpose |
| --- | --- |
| [01 Scope](01-scope.md) | Goals, users, priorities, non-goals, acceptance criteria |
| [02 Architecture](02-architecture.md) | Module boundaries, data flow, package layout |
| [03 Canonical model](03-model.md) | Versioned physical model, bindings, identities, variants |
| [04 Geometry](04-geometry.md) | Coordinates, shapes, matrices, bounds, picking |
| [05 Format adapters](05-adapters.md) | KLE, QMK, VIA, Vial, future formats and diagnostic contracts |
| [06 Scene, themes and state](06-scene.md) | Shared rendering input, layout versus presentation, interactions |
| [07 Rendering backends](07-renderers.md) | SVG, HTML/CSS, Canvas, image assets and exports |
| [08 API and integration](08-api.md) | Public TS/JS contracts, usage, lifecycle, web component |
| [09 Existing project research](research/09-projects.md) | Source-level comparison and reuse strategy |
| [10 Dependency research](research/10-packages.md) | Packages, licensing, selection gates and experiments |
| [11 Testing and quality](11-testing.md) | Fixture matrix, unit and browser tests, accessibility, security |
| [12 Roadmap](12-roadmap.md) | Ordered work packages, milestones and definition of done |
| [13 Risks and open questions](13-decisions.md) | Risk register and unresolved choices |
| [14 Personal keyboard catalog example](14-catalog-example.md) | Plain HTML consumer site, varied renderer integrations, collection profiles and fixture pages |
| [Architecture decision records](adr/README.md) | ADR convention, template, decision index and individual records |
| [Real keyboard fixture corpus](../tests/fixtures/keyboards/README.md) | Eight board configurations, source layouts, reference diagrams, provenance and checks |
| [Example physical layout](examples/layout.json) | Draft native format illustrating variants and rotation |
| [Example keymap](examples/keymap.json) | Separate binding data |
| [Catalog site directory](../site/README.md) | Planned static consumer site and editable build data |
| [Draft catalog profiles and research](examples/catalog/README.md) | Sample component choices and pinned source research |

## Reading order

1. Establish requirements and contracts (01–04).
2. Confirm source-format behavior and the library boundaries (05–08).
3. Run the reuse and dependency spikes (09–10).
4. Build using the test plan and milestone gates (11–12).
5. Review and record significant decisions in [ADRs](adr/README.md); track
   open questions and risks in [13](13-decisions.md).

Proposed API names and schema fields are intentionally consistent across the
documents. They are subject to change before the first public release.
