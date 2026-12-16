---
id: ADR-0016
status: proposed
date: 2026-12-16
tags: [appearance, architecture, api]
---

# Separate renderer, style, theme and color mode

## Context

The same board should retain a recognizable keycap set as a site changes
its surrounding light or dark colors. Canvas and standalone exports cannot
assume a live host stylesheet.

## Decision

Resolve named themes, style, overrides and the requested color mode into
concrete scene values. Keep mode preference observation in a browser helper.
Expose requested and resolved modes. Let the host decide persistence.

## Rationale

The draft treats flat and keycap as themes while the catalog uses theme
for a keycap palette. Distinguishing these axes makes switching either one
predictable and keeps pure compilation reproducible.

## Alternatives considered

Rely on inherited CSS and media queries. This would leave non-DOM outputs
without resolved colors. Provide a theme per combination. This would multiply
palette definitions as styles are added.

## Consequences

### Positive

The same inputs can be used during browser display and detached export.
A site can apply one mode across different board themes.

### Negative

Resolution order and state indicators become shared contracts. The browser
bridge must track OS changes and release listeners.

## Validation

Run C03–C05 and C08 and review the reference palette in three backends.
Revisit if a new painter cannot express its appearance with resolved data.

## References

- [Appearance](../16-theming.md)
- [ADR-0004](0004-shared-semantic-scene.md)
- [Tests](../11-testing.md#composable-controls-and-appearance)
