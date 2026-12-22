---
id: ADR-0018
status: accepted
date: 2026-12-16
tags: [geometry, model, validation]
---

# Require one simple physical contour per element in v1

## Context

The draft allows disconnected decorations and many rectangles in one union.
Connected strips can enclose a hole. The HTML design expects a single clip
polygon, so the accepted shape set affects every backend.

## Decision

Allow a single simple exterior, including edge-connected unions. Reject
corner-only joins, holes and disconnected islands for every kind. Represent
separate decals as separate elements. Validate topology in the model before
geometry constructs the ordered contour.

## Rationale

This limits a formerly broader proposal. It gives each accepted shape
consistent boundary, picking and drawing semantics without requiring a
multi-contour representation or a model-to-geometry dependency cycle.

## Alternatives considered

Allow multiple contours with winding rules. This increases implementation
and CSS fallback work. Render overlapping rectangles independently. This
can leave visible seams on ISO Enter.

## Consequences

### Positive

M1 can reject shapes consistently and M2 can focus on outline construction.
Disconnected clusters of separate elements remain supported.

### Negative

Multi-island decorations require separate IDs. Unsupported source geometry
requires a diagnostic and cannot be silently approximated.

## Validation

Check touching, holes, containment, a maximum-size union and the ISO notch
in S04. Revisit when a supported source requires multiple contours per ID.

## References

- [Outline validation](../04-geometry.md#outline-validation)
- [ADR-0003](0003-canonical-coordinate-system.md)
- [S04](../research/10-packages.md)
