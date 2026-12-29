---
id: ADR-0029
status: proposed
date: 2026-12-29
tags: [appearance, api]
---

# Ship flat keys without a style selector

## Context

In M3c review the maintainer found no useful improvement from raised keys.
Irregular keys needed a separate fallback and two renderers maintained depth geometry.

## Decision

Proposed replacement for the style requirement of [ADR-0016](0016-appearance.md).
Draw flat keys only. Remove the public style choice and depth-only data, not
themes, requested and resolved modes, role overrides or interaction cues.
Retain ADR-0016's palette and mode resolution rules.

## Rationale

One contour works across all shapes. A one-value option promises an unsupported choice.

## Alternatives considered

- Hide the selector: retains two painters and the public maintenance burden.
- Keep only a flat enum: adds no behavior for consumers.

## Consequences

### Positive

Both renderers use the same outline for every state.

### Negative

Callers must remove style inputs. Future depth styling needs a new use case and review.

## Validation

Check flat SVG and HTML in light and dark, including ISO corners, knob,
focus plus selection, legend clipping and rejection of obsolete input.

## References

- [M3c review](https://github.com/mattijs/keyviz/pull/7)
- [Appearance](../16-theming.md)
