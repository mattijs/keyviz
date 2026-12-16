---
id: ADR-0013
status: proposed
date: 2026-12-15
tags: [roadmap, rendering, architecture]
---

# Build HTML early and ship Canvas before the initial release

## Context

An SVG-first implementation can be appealing for layout geometry and vector export, but prolonged work with only one backend risks creating a scene tied to SVG. Canvas is also an explicit target of the project.

## Decision

Build minimal independent SVG and HTML renderers together at M3 using one shared scene. Add independent Canvas and PNG export at M6 before the initial 0.1 release. Do not delay HTML until the SVG backend is fully styled.

## Rationale

A second real implementation is the quickest test of renderer independence. Early cross-backend feedback exposes leaky contracts before adapters, styling and integrations depend on them; the raster backend completes the planned three-renderer scope.

## Alternatives considered

- **Finish SVG first and adapt it later.** Gives one polished backend earlier but increases rework risk.
- **Build all three backends in parallel at the outset.** Tests breadth immediately but spreads effort before shared geometry and model contracts stabilize.

## Consequences

### Positive

- Proves architecture early using actual working backends.
- Provides clear milestone gates and avoids a premature single-renderer API.

### Negative

- Early feature/styling depth may progress more slowly.
- Canvas conformance and export are release requirements, not optional extras.

## Validation

M3 gate requires independent SVG and HTML with the same scene, synchronized interactions and matching geometry. M6/M7 gate requires independent Canvas, PNG and SVG exports, browser conformance and documented limitations.

## References

- [Roadmap](../12-roadmap.md)
- [Architecture](../02-architecture.md)
- [Related ADR-0005](0005-independent-renderers.md)
