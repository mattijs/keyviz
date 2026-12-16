# 13 — Decision log, risks and open questions

Decisions marked **proposed** are starting defaults for implementation, not
irreversible choices. Update with dates, evidence and alternatives considered
as spikes finish. User has explicitly requested browser JS/HTML/CSS, diverse
layout JSON formats and multiple renderer implementations. Repository is MIT.

| ADR | Proposed decision | Rationale / rejected alternative |
| --- | --- | --- |
| 001 | Own versioned normalized model | KLE compact syntax and QMK geometry do not capture every other ecosystem's semantics. |
| 002 | Physical variants, bindings, theme and state separate | Layout layers are not physical choices; same geometry serves multiple maps. |
| 003 | Native u coordinates, clockwise rotation and board-space pivot | One affine contract; no per-renderer x/y/r math. |
| 004 | Shared semantic scene, thin backends | Avoid both SVG-only core and overly generic graphics engine. |
| 005 | Independent SVG, HTML and Canvas | Interactive DOM + raster export; no DOM screenshot masquerading as independent renderer. |
| 006 | Framework-independent TS/ESM, one package with subpaths first | Browser-native interoperability; workspace split if benefit proven. |
| 007 | Reuse parser and selected permissive utilities | Lower risk than hand-parsing KLE, less coupling than forking full editor. |
| 008 | Strict validation and literal legends | Untrusted layout imports cannot inject markup or silently misrepresent geometry. |
| 009 | No remote resolution by default | Self-contained/offline, privacy and deterministic tests. Keymap saves require explicit matching geometry. |
| 010 | Core immutable snapshots, optional controller | Multi-view synchronization; consumers can use own state management. |
| 011 | Cross-renderer geometry parity, per-backend visual parity | Actual physical shape must match; font and bevel may differ. |
| 012 | MIT policy: audit code, data, assets separately | Public repos have differing terms; avoid default copyleft runtime integration. |
| 013 | Build HTML early; Canvas before initial release | Proves multi-backend architecture; no SVG concepts leaked into core. |
| 014 | Geometry-only import first, full logical saves later | Major mapping ambiguity separate from rendering. Native keymaps still supported in v1. |

## Risks and mitigation

| Risk | Impact | Mitigation/gate |
| --- | --- | --- |
| KLE parser version/fork differences | Incorrect positions/legends | S01 golden comparison; adapter isolation |
| VIA alternatives packed outside board | Incorrect variant bounds and mapping | S05 translation/coverage checks; fail ambiguous choices |
| Rotation pivot mismatch across formats | Systematically clipped/misaligned keys | Golden off-center rotation, negative bounds; adapter-specific conversion |
| Concave key shape in HTML | Seams or clickable notch | Shared outline/clip-path and hit-test; flat fallback for bevel |
| Matrix IDs reused between choices | Wrong keymap bindings | Scope IDs to named layout, active choices before mapping, ambiguity diagnostic |
| SVG/HTML/Canvas text differences | Inconsistent appearance | Semantic anchors/clip, pin test fonts, document approximate visual parity |
| State/lifecycle feedback loops | Duplicate events/focus loss | Stable keyed nodes, typed callbacks and disposal conformance |
| Browser Canvas max size/tainted asset | Export failure | Validate allocation limits, local assets, explicit failures and WebKit tests |
| Overengineering multi-package setup | Slow delivery | Single package subpaths; split later |
| Upstream code and asset licenses | Distribution obligations | MIT compatibility review, record provenance, no bulk board corpus |
| Malicious layout JSON | injection/resource exhaustion | Strict parse, text escaping, limits, fuzz and CSP review |
| Scope creep into firmware/editor/CAD | Delayed renderer | M8+ backlog; release gates scoped to rendering and import |
| Unverified source assumptions | Wrong reuse choice | Run spikes before adopting dependencies; document evidence/limitations |

## Questions to resolve before freezing API

- Which KLE parser passes actual legacy and modern fixtures with minimal bundle?
- Whether native schema source-of-truth should be Ajv/JSON Schema, Zod or
  another approach; choose in S03, not by preference alone.
- Do we need all VIA/Vial alternative shapes for first release, or publish a
  defined supported subset and diagnostics for complex unsupported variants?
- Should we support arbitrary polygons beyond simple outlines with no holes in
  first release? Current proposal rect, circle, rect-union, simple polygon.
- How much fidelity to KLE's stepped/ghost/nub/front labels is essential?
- Does "image-based" primarily mean downloadable PNG, a photorealistic keycap
  sprite renderer, or both? Plan includes actual Canvas renderer at M6 and
  optional asset painter at M8. Asset fidelity may justify earlier priority.
- Are optional custom element, server-side Node export and exact HTML screenshot
  output useful enough to accelerate? Not necessary for initial interactive web.
- Which npm package name and supported Node/browser versions? Verify availability
  and agree before public package publication. Repository name is keyviz.
- Do we want a large local definition catalog as a separate dataset package?
  Decide licensing and update workflow before shipping. Initial local imports.

## Decision record template

```text
ADR-NNN: title
Date / status (proposed, accepted, superseded)
Context and requirement
Alternatives considered
Evidence (tests, benchmark, source URL/revision, license)
Decision and consequences
Follow-up work and migration
```

Record decisions in the repository rather than letting them live only in
conversation. Update relevant design pages if implementation changes contracts.
