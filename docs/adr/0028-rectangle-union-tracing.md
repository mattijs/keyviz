---
id: ADR-0028
status: accepted
date: 2026-12-24
tags: [geometry, validation, dependencies]
---

# Trace rectangle union contours with the model's edge grid

## Context

[ADR-0025](0025-owned-geometry.md) deferred the rectangle union primitive
until S04. [ADR-0018](0018-single-contour.md) requires one simple exterior.
M1 already validates rectangle unions by tracing exposed edges on a grid split
at the input rectangle coordinates.

## Decision

Use the model's existing edge traversal for topology validation and for
emitting the clockwise, seam-free rectangle union contour. Retain the
physical rectangle and circle primitives, and canonicalize validated general
polygons separately. Keep the v1 rectangle limit and current diagnostics.

## Rationale

[S04](../research/s04-shape-union.md) matched the independent ISO and stepped
fixtures and the maximum-size staircase. Sharing the traversal keeps the
validation and contour rules aligned. It retains distinct representable
rectangle edges where the polygon-clipping trial snapped coordinates together.

## Alternatives considered

`polygon-clipping` provides broader polygon Boolean operations and matched
ordinary cases. It requires the model topology checks plus a ring adapter and
filled a valid narrow slit in the trial. A second owned contour algorithm
would retain the ability to preserve exact edges at the cost of maintaining
two implementations of the topology rule.

## Consequences

### Positive

Geometry and validation agree on corner contacts, holes and disconnected
rectangles. The implementation uses the existing module direction and adds
no runtime dependency.

### Negative

Grid size grows with the product of the counts of distinct axis coordinates.
The method is limited to axis-aligned rectangle unions in local coordinates.

## Validation

Replay S04 and the exhaustive grid test. Use the independent F03 notch in
production picking at M2c. Revisit this decision if a supported source needs
general polygon Boolean operations or the validated rectangle limit changes.

## References

- [M2 approval for PR #5](https://github.com/mattijs/keyviz/pull/5) on 2026-12-27
- [Geometry contract](../04-geometry.md#outline-validation)
- [S04 results and replay](../research/s04-shape-union.md)
