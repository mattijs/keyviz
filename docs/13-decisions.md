# 13 — Risks and open questions

The decisions previously listed here now live as individual
[architecture decision records](adr/README.md). Consult the ADR index for
decision status, rationale, alternatives, consequences and validation plans.
This page retains cross-cutting risks and unresolved design questions.

## Risks and mitigation

| Risk | Impact | Mitigation/gate |
| --- | --- | --- |
| KLE parser version/fork differences | Incorrect positions/legends | S01 reference cases and internal VIA/Vial reader checks at M5 |
| VIA alternatives packed outside board | Incorrect variant bounds and mapping | S05 translation/coverage checks; fail ambiguous choices |
| Rotation pivot mismatch across formats | Systematically clipped/misaligned keys | Golden off-center rotation, negative bounds; adapter-specific conversion |
| Concave key shape in HTML | Seams or clickable notch | Shared outline/clip-path and hit-test; flat fallback for bevel |
| Matrix IDs reused between choices | Wrong keymap bindings | Scope IDs to named layout, active choices before mapping, ambiguity diagnostic |
| SVG/HTML/Canvas text differences | Inconsistent appearance | Semantic anchors/clip, pin test fonts, document approximate visual parity |
| State/lifecycle feedback loops | Duplicate events/focus loss | Stable keyed nodes, typed callbacks and disposal conformance |
| Browser Canvas max size/tainted asset | Export failure | Validate allocation limits, local assets, explicit failures and WebKit tests |
| Overengineering multi-package setup | Slow delivery | Single package subpaths; split later |
| Accidental publication | Unintended registry distribution | [Private package check](11-testing.md#private-package-check) from M0a, local tarball tests only |
| Upstream code and asset licenses | Distribution obligations | MIT compatibility review, record provenance, no bulk board corpus |
| Malicious layout JSON | injection/resource exhaustion | Strict parse, text escaping, limits, fuzz and CSP review |
| Scope creep into firmware/editor/CAD | Delayed renderer | M8+ backlog; release gates scoped to rendering and import |
| Unverified source assumptions | Wrong reuse choice | Run spikes before adopting dependencies; document evidence/limitations |

## Validation plan for 0.1

Verify these accepted decisions at the relevant [roadmap milestones](12-roadmap.md#early-assignments).
Record the results and any unresolved issues with each assignment.

| Decision | Accepted baseline | Implementation checks |
| --- | --- | --- |
| Development environment | Node and npm minima for installs, exact CI versions and pinned Playwright Chromium | [Clean setup and verification](19-development.md), [broader browser coverage](11-testing.md#browser-and-export-tests) |
| Controls and composition | Viewer, standalone and host-only, one snapshot and command path | [ADR-0015](adr/0015-composable-controls.md), C01–C03 and C07 |
| Mode and themes | Independent style, palette and requested mode. Explicit light default, opt-in system following | [ADR-0016](adr/0016-appearance.md), C04–C05 and C08 |
| Inactive addresses | Dormant when declared. Unknown and conflicting active actions fail | [ADR-0017](adr/0017-binding-resolution.md), paired examples and sparse indices |
| Shape scope | One simple exterior per element, separate decorations for islands | [ADR-0018](adr/0018-single-contour.md), M1 validity and S04 contour cases |
| Independent views | Per-view frame, zoom, crop and filter | [ADR-0021](adr/0021-viewports.md), F28–F29 and F32 |
| Highlight membership | Physical IDs or active binding query, ordered paint | [ADR-0022](adr/0022-highlights.md), F30–F31 |
| State ownership | Same public pure transition for host and optional store | [ADR-0010](adr/0010-immutable-core-optional-controller.md), F34 |
| Export mode | DOM-free SVG, browser PNG, portable painter | [ADR-0023](adr/0023-raster-targets.md), C08, F33, S06 and S07 |

## Questions to resolve before freezing API

- Review [compact authoring](adr/0027-compact-authoring.md) before M1f.
  Are the defaults and source paths clear for hand-authored layouts?
- Which embedded row reader passes the [M5 checks](adr/0024-kle-parser.md)
  for VIA/Vial, including rotation, slot metadata and clean packaging?
- Review [geometry ownership](adr/0025-owned-geometry.md) before S04 and
  [schema generation](adr/0026-schema-generation.md) before M1a. Prove
  type generation and deterministic multi-error ordering on the full model.
- Which VIA v2, v3 and Vial dialect cases pass S05? Document only the verified
  subset. Reject ambiguous placement.
- At M8+, is there a standalone KLE workflow that justifies editor-specific
  label, font and metadata support?
- Keep R14 asset skins in the backlog unless a demonstrated consumer need
  changes priorities. Canvas and PNG are already in the 0.1 scope.
- Which font and platform differences remain after S07? Keep a production
  Node PNG adapter optional. Node SVG is part of M6.
- Do we want a large local definition catalog as a separate dataset package?
  Decide licensing and update workflow before shipping. Initial local imports.
