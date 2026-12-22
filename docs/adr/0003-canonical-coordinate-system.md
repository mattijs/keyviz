---
id: ADR-0003
status: accepted
date: 2026-12-15
tags: [geometry, model, rendering]
---

# Use keyboard units and a shared rotation convention

## Context

Layouts may have fractional key sizes, negative coordinates, rotated clusters and non-central rotation origins. Browser rendering technologies expose different transform interfaces.

## Decision

Use keyboard units (u), x right/y down, clockwise degrees, local shapes and an unrotated board-space pivot (defaulting to pose x/y). Compute a single affine transform and its inverse in shared geometry; derive viewport fitting separately. Do not destructively rebase or scale source coordinates.

## Rationale

An explicit transform contract avoids backend-specific rotation and offset calculations. Keeping original precision and resolving only active shapes makes bounds, clipping and point picking deterministic.

## Alternatives considered

- **Use CSS pixels throughout.** Convenient in HTML but couples physical geometry to a display scale.
- **Let browsers resolve source positions and rotate each key about its center.** Simpler code per renderer, but fails off-center rotations and introduces inconsistent bounds.

## Consequences

### Positive

- Predictable geometry independent of viewport size or device pixel ratio.
- Shared transform, bounds and hit-test logic.

### Negative

- Adapters must translate each format's own pivot and axis semantics correctly.
- Requires well-tested matrix and outline utilities.

## Validation

Use the documented 90-degree off-center golden transform, inverse round-trips, negative bounds, concave ISO Enter and rotated split/thumb fixtures at M2. Test parity within the geometry tolerances from the test plan.

## References

- [Geometry contract](../04-geometry.md)
- [Canonical model](../03-model.md)
- [Testing](../11-testing.md)
