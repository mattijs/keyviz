# 13 — Risks and open questions

The proposed decisions previously listed here now live as individual
[architecture decision records](adr/README.md). Consult the ADR index for
decision status, rationale, alternatives, consequences and validation plans.
This page retains cross-cutting risks and unresolved design questions.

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
