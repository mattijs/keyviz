# Architecture decision records (ADRs)

An ADR captures a significant decision about Keyviz, the context in which it
was made, **why** one approach was preferred, and the consequences of that
choice. These records are the historical record of decisions; design
documents describe the current proposed or implemented architecture.

## When to write an ADR

Write one when a choice materially affects project direction or constrains
future work: module boundaries, canonical data/geometry contracts, public APIs,
renderer strategy, major dependencies, security/privacy, licensing,
compatibility or meaningful implementation trade-offs. Record decisions that
would be costly to reverse or difficult for a future contributor to understand
from the code alone.

Do not create one for every bug fix, small refactor, formatting choice or
routine implementation of an existing decision. If scope is uncertain, use
the test: would a future contributor benefit from knowing why this choice was
made?

## Format and naming

Use the [template](template.md). One decision per Markdown file, usually
about half a page to two pages, named `NNNN-short-kebab-case-title.md`.
Use the next unused zero-padded number; never reuse an ID. Include the ID
(`ADR-NNNN`), status, date of record creation, and tags in YAML front matter.
Update the index below when adding or changing the status of a record.

The sections are:

- **Context:** the problem, constraints and relevant evidence.
- **Decision:** the selected approach and scope; for proposals, the recommendation.
- **Rationale:** why this choice is preferred; explicitly distinguish assumptions
  and expectations from observed evidence.
- **Alternatives considered:** plausible options and their trade-offs.
- **Consequences:** benefits and costs, including limitations or new obligations.
- **Validation:** how to verify the decision, and when to revisit it.
- **References:** relevant design pages, test results, issues, pull requests,
  related ADRs and upstream sources with revisions when relevant.

This is a lightweight variation of [Markdown Architectural Decision Records
(MADR)](https://adr.github.io/madr/) and [Michael Nygard's original ADR
format](https://cognitect.com/blog/2011/11/15/documenting-architecture-decisions),
with explicit rationale and validation. No separate ADR tool is required.

## Status and lifecycle

| Status | Meaning |
| --- | --- |
| `proposed` | Recommended approach, pending maintainer acceptance. |
| `accepted` | Maintainer-approved decision; follow it in subsequent work. |
| `rejected` | Proposal was considered and declined; keep for history. |
| `superseded` | Replaced by a newer accepted ADR; link to its replacement. |
| `deprecated` | No longer recommended or applicable, without a direct replacement. |

1. Review relevant existing ADRs before making a significant decision.
2. Draft a proposed record with the evidence available and note uncertainties.
   The maintainer reviews and accepts or rejects it; don't infer acceptance
   merely because it was committed or used as a planning default.
3. Update the record's status and index when reviewed; link the review, issue,
   PR or other decision evidence where available. Update affected design docs.
4. Keep accepted decisions as historical records. Fix typos or add links if
   necessary, but don't rewrite their substantive rationale to match a new
   implementation. For a changed decision, create a new proposed ADR linking
   back to the existing one. Only when accepted, mark the old record
   `superseded` and link forward to the replacement (and vice versa).
   Record why and when a decision is rejected or deprecated.

When working on a proposal, clarify important unresolved decisions before
committing to a conflicting direction. Record exploratory results and revisit
triggers without pretending an experiment has already succeeded. Link ADR IDs
in significant implementation tasks or PRs when useful.

## Index

The maintainer accepted ADR-0001 through ADR-0023 on 2026-12-22 as part
of [PR #1](https://github.com/mattijs/keyviz/pull/1). Each record retains
its original creation date. The decisions guide implementation. Their
validation steps remain on the [roadmap](../12-roadmap.md).

| ID | Decision | Status |
| --- | --- | --- |
| ADR-0001 | [Own a versioned normalized layout model](0001-normalized-layout-model.md) | accepted |
| ADR-0002 | [Separate physical variants, bindings, theme and state](0002-separate-geometry-bindings-theme-state.md) | accepted |
| ADR-0003 | [Use keyboard units and a shared rotation convention](0003-canonical-coordinate-system.md) | accepted |
| ADR-0004 | [Compile a shared semantic scene and keep backends thin](0004-shared-semantic-scene.md) | accepted |
| ADR-0005 | [Implement independent SVG, HTML/CSS and Canvas renderers](0005-independent-renderers.md) | accepted |
| ADR-0006 | [Use framework-independent TypeScript/ESM and one npm package initially](0006-framework-independent-package.md) | accepted |
| ADR-0007 | [Reuse proven parsers and isolated permissive utilities](0007-targeted-parser-and-utility-reuse.md) | accepted |
| ADR-0008 | [Validate untrusted layouts strictly and render legends literally](0008-strict-validation-literal-legends.md) | accepted |
| ADR-0009 | [Keep imports local and require explicit geometry resolution](0009-offline-explicit-layout-resolution.md) | accepted |
| ADR-0010 | [Use immutable snapshots and an optional state controller](0010-immutable-core-optional-controller.md) | accepted |
| ADR-0011 | [Require cross-renderer geometry parity and backend-specific visual parity](0011-geometry-parity-backend-visual-parity.md) | accepted |
| ADR-0012 | [Audit code, layout data and visual assets separately](0012-license-and-provenance-policy.md) | accepted |
| ADR-0013 | [Build HTML early and ship Canvas before the initial release](0013-prove-multiple-backends-early.md) | accepted |
| ADR-0014 | [Prioritize physical geometry imports over full logical save formats](0014-geometry-import-first.md) | superseded |
| ADR-0015 | [Compose optional controls over a public controller](0015-composable-controls.md) | accepted |
| ADR-0016 | [Separate renderer, style, theme and color mode](0016-appearance.md) | superseded |
| ADR-0017 | [Preserve key bindings across physical layout changes](0017-binding-resolution.md) | accepted |
| ADR-0018 | [Require one simple physical contour per element in v1](0018-single-contour.md) | accepted |
| ADR-0019 | [Enforce private local packaging](0019-private-package.md) | accepted |
| ADR-0020 | [Test the same examples that Expo displays](0020-executable-examples.md) | accepted |
| ADR-0021 | [Keep the viewport local to each view](0021-viewports.md) | accepted |
| ADR-0022 | [Resolve highlight groups separately from selection](0022-highlights.md) | accepted |
| ADR-0023 | [Separate raster drawing, targets and encoding](0023-raster-targets.md) | accepted |
| ADR-0024 | [Defer standalone KLE import and isolate embedded rows in VIA and Vial](0024-kle-parser.md) | accepted |
| ADR-0025 | [Keep geometry and picking in Keyviz](0025-owned-geometry.md) | accepted |
| ADR-0026 | [Generate native types and standalone validators from JSON Schema](0026-schema-generation.md) | accepted |
| ADR-0027 | [Expand compact layouts into native documents](0027-compact-authoring.md) | accepted |
| ADR-0028 | [Trace rectangle union contours with the model's edge grid](0028-rectangle-union-tracing.md) | accepted |
| ADR-0029 | [Ship flat keys without a style selector](0029-flat-appearance.md) | accepted |
| ADR-0030 | [Keep interaction and highlights local to each view](0030-view-local-state.md) | accepted |
| ADR-0031 | [Import one resolved QMK board and preserve both address systems](0031-resolved-qmk.md) | proposed |

The maintainer accepted ADR-0029 and ADR-0030 in [PR #7](https://github.com/mattijs/keyviz/pull/7) on 2026-12-29. ADR-0029 replaces ADR-0016, retaining its palette and color mode rules.

The maintainer accepted ADR-0024 through ADR-0027 in [PR #3](https://github.com/mattijs/keyviz/pull/3)
on 2026-12-23. ADR-0024 supersedes ADR-0014.

For unresolved questions and the risk register, see [Risks and open questions](../13-decisions.md).
