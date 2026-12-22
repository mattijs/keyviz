---
id: ADR-0011
status: accepted
date: 2026-12-15
tags: [testing, geometry, rendering]
---

# Require cross-renderer geometry parity and backend-specific visual parity

## Context

SVG, HTML and Canvas differ in text metrics, antialiasing, paint and styling. A user expects the same keyboard layout and interactive region regardless of backend, but pixel-identical output across browser technologies is not always realistic.

## Decision

Share exact physical outlines, active variants, transforms, bounds and hit-test semantics across renderers, within documented numerical/display tolerances. Verify each backend's visual appearance using its own browser-specific snapshots. Treat different fonts, bevels and antialiasing as documented appearance differences, not a license for geometric drift.

## Rationale

Geometry is the invariant that matters to the keyboard representation. Allowing appropriate native visual effects prevents lowest-common-denominator styling and fragile pixel-perfect tests across distinct technologies.

## Alternatives considered

- **Assert pixel-identical cross-backend output.** Strict visual guarantees, but brittle for browser text and rendering differences.
- **Use only independent screenshots.** Easy to author, but may miss inconsistent geometry and incorrect hit regions.

## Consequences

### Positive

- Detect real physical and interaction regressions independently of appearance.
- Allow backend-appropriate styling and stable visual snapshots.

### Negative

- Maintain both geometry-conformance and visual-regression suites.
- Need explicit tolerance policies, pinned fonts and controlled screenshot environments.

## Validation

Compare shared scene outlines/bounds and browser measured positions with the tolerances in the geometry contract. Test picking at ISO concavity and rotary encoder edges; use per-backend/per-browser visual goldens for real and synthetic fixtures.

## References

- [Geometry tolerances](../04-geometry.md)
- [Testing](../11-testing.md)
- [Rendering backends](../07-renderers.md)
- [Real keyboard fixtures](../../tests/fixtures/keyboards/README.md)
