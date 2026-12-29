---
id: ADR-0016
status: superseded
date: 2026-12-16
tags: [appearance, architecture, api]
---

# Separate renderer, style, theme and color mode

Superseded on 2026-12-29 by [ADR-0029](0029-flat-appearance.md), which retains the palette and mode rules but removes the rendering style choice.

## Context

The same board should retain a recognizable keycap set as a site changes
its surrounding light or dark colors. Canvas and standalone exports cannot
assume a live host stylesheet.

## Decision

Resolve named themes, style, overrides and the requested color mode into
concrete scene values. Keep mode preference observation in a browser helper.
Expose requested and resolved modes. Let the host decide persistence.

Require complete light and dark palettes. Include named highlight swatches
in both modes. Keep shared measurements in the theme metrics. Use ordinary
object composition to reuse identical colors.

## Rationale

The draft treats flat and keycap as themes while the catalog uses theme
for a keycap palette. Distinguishing these axes makes switching either one
predictable and keeps pure compilation reproducible.

## Alternatives considered

A shared palette patch would introduce another precedence rule and make
a theme depend on implicit defaults. Requiring full palettes makes the
result inspectable before rendering.

Rely on inherited CSS and media queries. This would leave non-DOM outputs
without resolved colors. Provide a theme per combination. This would multiply
palette definitions as styles are added.

## Consequences

### Positive

The same inputs can be used during browser display and detached export.
A site can apply one mode across different board themes.

### Negative

Authors must supply both palettes. All renderers must agree on resolution
order and state indicators. The browser bridge must track OS changes and
release listeners.

## Validation

Run C03–C05 and C08 and review the reference palette in three backends.
Revisit if a new painter cannot express its appearance with resolved data.

## References

- [Appearance](../16-theming.md)
- [ADR-0004](0004-shared-semantic-scene.md)
- [Tests](../11-testing.md#composable-controls-and-appearance)
